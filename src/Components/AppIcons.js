import React from 'react';
import { Image } from 'react-native';

const appIcons = {
  add: require('../Resource/add.png'),
  ben: require('../Resource/Ben.png'),
  cam: require('../Resource/camera.png'),
  chat: require('../Resource/chat.png'),
  chat2: require('../Resource/chat2.png'),
  chest: require('../Resource/Chest.png'),
  close: require('../Resource/Close.png'),
  col: require('../Resource/Collar.png'),
  comp: require('../Resource/complete.png'),
  comp1: require('../Resource/complete1.png'),
  cuff: require('../Resource/Cuff.png'),
  dsp: require('../Resource/DoubleSidePocket.png'),
  edit: require('../Resource/edit.png'),
  eye: require('../Resource/Eye.png'),
  eye1: require('../Resource/Eye1.png'),
  eye2: require('../Resource/Eye2.png'),
  fp: require('../Resource/FrontPocket.png'),
  hben: require('../Resource/HalfBen.png'),
  hem: require('../Resource/Hemline.png'),
  home: require('../Resource/home.png'),
  i1: require('../Resource/Icon1.png'),
  i2: require('../Resource/Icon2.png'),
  i3: require('../Resource/Icon3.png'),
  i4: require('../Resource/Icon4.png'),
  i5: require('../Resource/Icon5.png'),
  i6: require('../Resource/Icon6.png'),
  i7: require('../Resource/Icon7.png'),
  i8: require('../Resource/Icon8.png'),
  i9: require('../Resource/Icon9.png'),
  i10: require('../Resource/Icon10.png'),
  i11: require('../Resource/Icon11.png'),
  i12: require('../Resource/Icon12.png'),
  i13: require('../Resource/Icon13.png'),
  i14: require('../Resource/Icon14.png'),
  i15: require('../Resource/Icon15.png'),
  i16: require('../Resource/Icon16.png'),
  i17: require('../Resource/Icon17.png'),
  i18: require('../Resource/Icon18.png'),
  i19: require('../Resource/Icon19.png'),
  i20: require('../Resource/Icon20.png'),
  i21: require('../Resource/Icon21.png'),
  i22: require('../Resource/Icon22.png'),
  i23: require('../Resource/Icon23.png'),
  lo: require('../Resource/LegOpen.png'),
  len: require('../Resource/Length.png'),
  logo: require('../Resource/logo.jpg'),
  loos: require('../Resource/Loosing.png'),
  mike: require('../Resource/mike.png'),
  neck: require('../Resource/Neck.png'),
  no: require('../Resource/NoIcon.png'),
  noti: require('../Resource/notification.png'),
  pat: require('../Resource/Patti.png'),
  pend: require('../Resource/Pending.png'),
  pend1: require('../Resource/Pending1.png'),
  prof: require('../Resource/profile.png'),
  profFill: require('../Resource/profile_fill.png'),
  rd: require('../Resource/RoundDaman.png'),
  search: require('../Resource/search.png'),
  send: require('../Resource/send.png'),
  sew: require('../Resource/sewing-machine.png'),
  sew1: require('../Resource/sewing-machine1.png'),
  shal: require('../Resource/Shalwar.png'),
  shp: require('../Resource/ShalwarPocket.png'),
  sh: require('../Resource/Shoulder.png'),
  srs: require('../Resource/SimpleRoundSleeve.png'),
  ss: require('../Resource/SimpleSleeve.png'),
  sp: require('../Resource/SingleSidePocket.png'),
  slv: require('../Resource/Sleeve.png'),
  sd: require('../Resource/SquareDaman.png'),
  stch: require('../Resource/stitchingIcon.png'),
  trash: require('../Resource/trash.png'),
  usr: require('../Resource/userrrr.jpg'),
  vb: require('../Resource/vectorbody.jpg'),
  wa: require('../Resource/whatsapp.png'),
  sessior: require('../Resource/sessior.png'),
};


// Reusable component
const AppIcons = ({ name, size = 24, style }) => {
  const source = appIcons[name];
  if (!source) return null;

  return (
    <Image
      source={source}
      style={[{ width: size, height: size, resizeMode: 'contain' }, style]}
    />
  );
};

export default AppIcons;
