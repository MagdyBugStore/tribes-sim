// herds.cpp: the flocks. Grazing and bran, breeding at pastoral rates,
// milking, natural deaths. Slaughter itself is a chain stage in economy.cpp
// (the butcher's recipe), so herds shrink ONLY by slaughter, sale or death -
// never by magic. Sources and assumptions: docs/REALISM_AUDIT.md, "Herds
// never bred".
#include <cmath>
#include <set>

#include "world.hpp"

namespace tribes {

namespace {

struct Rates {
    double breeding_share;   // breeding females per head of the herd
    double births_per_year;  // parturitions per breeding female
    double litter;           // young per parturition
    double young_deaths;     // share of the young lost
    double adult_deaths;     // share of the herd lost per year
};

// Goats and sheep: FAO, traditional pastoral systems (S16). Camels: northern
// Kenya pastoral herds (S17). NOT sourced: the three breeding shares and the
// camel's adult deaths.
Rates rates_of(int item, const World& w) {
    if (item == w.ix.goat) return {0.60, 1.094, 1.22, 0.297, 0.122};
    if (item == w.ix.sheep) return {0.60, 0.961, 1.06, 0.293, 0.134};
    return {0.45, 12.0 / 27.9, 1.0, 0.25, 0.10};
}

constexpr double YEAR = 360.0;  // the sim year

// Inheritance can hand a herder a second record for animals they already
// keep. The heads are one stock, so the records become one herd.
void merge_herds(World& w) {
    std::set<std::pair<int, int>> seen;
    size_t kept = 0;
    for (size_t k = 0; k < w.herds.size(); ++k) {
        const Herd h = w.herds[k];
        if (seen.insert({h.owner, h.item}).second)
            w.herds[kept++] = h;
        else
            w.find_herd(h.owner, h.item)->surplus += h.surplus;
    }
    w.herds.resize(kept);
}

}  // namespace

Herd* World::find_herd(int owner, int item) {
    for (auto& h : herds)
        if (h.owner == owner && h.item == item) return &h;
    return nullptr;
}

void herds_daily(World& w) {
    merge_herds(w);
    // How full the pasture is: the herds the valley was founded with are what
    // it carries (NOT sourced).
    std::map<int, double> grazing;
    for (auto& h : w.herds)
        if (w.people[static_cast<size_t>(h.owner)].alive)
            grazing[h.item] +=
                w.people[static_cast<size_t>(h.owner)]
                    .stock[static_cast<size_t>(h.item)];

    for (auto& h : w.herds) {
        Person& owner = w.people[static_cast<size_t>(h.owner)];
        if (!owner.alive) continue;
        const ItemDef& d = w.data.items[static_cast<size_t>(h.item)];
        double& heads = owner.stock[static_cast<size_t>(h.item)];
        if (heads < 1) continue;

        const double females = heads * 0.6;

        // Feeding: pasture and water keep a herd in ordinary condition (1.0,
        // where the sourced rates apply, since those flocks live on pasture);
        // bran lifts it a little, thirst pulls it down.
        double bran_want = heads * 0.15;  // kg per day
        double bran_have = owner.stock[static_cast<size_t>(w.ix.bran)];
        double bran_used = std::min(bran_want, bran_have);
        if (bran_used > 0)
            stock_destroy(w, h_person(h.owner), w.ix.bran, bran_used,
                          "consumption");
        double fed = 1.0 + 0.1 * (bran_want > 0 ? bran_used / bran_want : 0.0);
        // The herd drinks at its tribe's wells and, when those run dry, at
        // any well with water (the desert's right, S10).
        double drink = heads * (h.item == w.ix.camel ? 9.0 : 4.0);
        double got = 0;
        for (bool own : {true, false})
            for (auto& x : w.wells) {
                if ((x.tribe == owner.tribe) != own) continue;
                double take = std::min(drink - got,
                                       x.stock[static_cast<size_t>(w.ix.water)]);
                if (take <= 0) continue;
                stock_destroy(w, h_well(x.id), w.ix.water, take,
                              "consumption");
                got += take;
            }
        if (!w.wells.empty())
            fed *= drink > 0 ? (0.6 + 0.4 * got / drink) : 0.6;
        h.health = clampd(h.health + (fed - h.health) * 0.05, 0.5, 1.2);

        const Rates r = rates_of(h.item, w);

        // Natural deaths: old age and hardship, more when the herd starves.
        double mortality = heads * r.adult_deaths / YEAR * (2.0 - h.health);
        mortality = std::min(mortality, heads);
        if (mortality > 0.001)
            stock_destroy(w, h_person(h.owner), h.item, mortality,
                          "spoilage");  // carrion, a named loss

        // Breeding: the year's young arrive a little each day. A herd is a
        // fraction-valued stock, so a small flock breeds too. A crowded
        // pasture raises fewer young, none at a quarter over what it carries.
        const double carries = d.start_total * w.scale;
        const double room =
            carries > 0
                ? clampd((1.25 - grazing[h.item] / carries) / 0.25, 0.0, 1.0)
                : 1.0;
        const double born = heads * r.breeding_share * r.births_per_year *
                            r.litter * (1.0 - r.young_deaths) / YEAR *
                            h.health * room;
        if (born > 0)
            stock_create(w, h_person(h.owner), h.item, born, "birth");
        // Only the increase is for sale: what the flock gained beyond
        // replacing its dead. The breeding stock stays.
        h.surplus = clampd(h.surplus + born - mortality, 0.0, heads);

        // Milking: lactating females give milk the herder sells.
        if (h.item == w.ix.goat || h.item == w.ix.sheep ||
            h.item == w.ix.camel) {
            double per_head = h.item == w.ix.camel ? 2.0 : 0.4;
            double liters = females * 0.45 * per_head * h.health;
            if (liters > 0.01) {
                stock_create(w, h_person(h.owner), w.ix.milk, liters,
                             "milking");
            }
        }
        // Shearing: twice a year the sheep give their wool.
        if (h.item == w.ix.sheep && (w.tick % 180) == 30) {
            double wool = heads * 0.6;  // kg per head per shearing
            stock_create(w, h_person(h.owner), w.ix.wool, wool, "shearing");
        }
    }

    // Herders sell their milk and wool into the suq, and surplus stock to
    // the butchers is handled by the butcher's own buying.
    // The day's dairymen by tribe, listed once instead of scanning the
    // whole valley for every herder with milk to sell.
    std::map<int, std::vector<int>> dairymen;
    for (auto& q : w.people)
        if (q.alive && q.role == "Dairyman") dairymen[q.tribe].push_back(q.id);
    for (auto& p : w.people) {
        if (!p.alive) continue;
        if (p.role != "Herder" && p.role != "CamelHerder") continue;
        double milk = p.stock[static_cast<size_t>(w.ix.milk)];
        double keep = p.role == "Dairyman" ? milk : 2.0;
        if (milk > keep) {
            // The dairymen buy first for their laban and cheese.
            double sell = milk - keep;
            for (int qid : dairymen[p.tribe]) {
                if (sell <= 0.005) break;
                Person& q = w.people[static_cast<size_t>(qid)];
                if (q.id == p.id) continue;
                double want = 40.0 - q.stock[static_cast<size_t>(w.ix.milk)];
                if (want <= 0) continue;
                double units = std::min(sell, want);
                double price = fils(w.data.items[static_cast<size_t>(w.ix.milk)]
                                        .base_price *
                                    0.9);
                double cost = fils(units * price);
                if (q.pouch < cost) {
                    units = std::floor(q.pouch / price * 100.0) / 100.0;
                    cost = fils(units * price);
                }
                if (units <= 0.005) continue;
                if (transfer(w, person_acc(q.id), person_acc(p.id), cost,
                             "milk for the dairy", false)) {
                    move_stock(w, w.ix.milk, units, h_person(p.id),
                               h_person(q.id), "milk for the dairy", false);
                    sell -= units;
                }
            }
            if (sell > 0.005) {
                extern double sell_to_market_pub(World&, Person&, int, double,
                                                 const char*);
                sell_to_market_pub(w, p, w.ix.milk, sell, "milking");
            }
        }
        double wool = p.stock[static_cast<size_t>(w.ix.wool)];
        if (wool > 1) {
            extern double sell_to_market_pub(World&, Person&, int, double,
                                             const char*);
            sell_to_market_pub(w, p, w.ix.wool, wool, "shearing");
        }
    }
}

}  // namespace tribes
