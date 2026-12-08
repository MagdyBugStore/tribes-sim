// Shared between tools/bake_anims.mjs (node) and characters.js (browser). No imports.
export const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
export const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 0, 17, 18];
// clip name -> Mixamo file (without .fbx) in the local download folder
export const CLIPS = {
  idle: 'Idle', idle2: 'Breathing_Idle', walk: 'Walking_inplace', run: 'Running_inplace',
  carry: 'Holding_Walk', hold: 'Holding_Idle', gesture: 'Hands_Forward_Gesture',
  give: 'Taking_Item', pick: 'Picking_Up', lift: 'Lifting_Object', crouch: 'Crouch_Idle',
  wave: 'Standing_Greeting', cheer: 'Cheering', sitTalk: 'Sitting_Talking', sitClap: 'Sitting_Clap',
};
