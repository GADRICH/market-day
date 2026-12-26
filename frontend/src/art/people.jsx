// The people of the market, drawn as SVG.
// <Seller> is head and shoulders behind a stall; its origin is the bottom of the neck.
// <Walker> is a shopper on foot; its origin is the ground between the feet.
import { memo, useContext } from 'react';
import { AvatarContext } from '../avatar.js';

const DARK = '#17110e';
const HAIR = '#1b1512';

const HAIRSTYLES = {
  afro: (
    <path d="M-34 -52C-50 -66 -46 -90 -32 -97C-22 -112 22 -112 32 -97C46 -90 50 -66 34 -52C32 -66 28 -75 18 -77C6 -80 -8 -80 -18 -77C-28 -75 -32 -66 -34 -52Z" fill={HAIR} />
  ),
  braids: (
    <>
      <path d="M-34 -56C-40 -102 40 -102 34 -56C32 -68 26 -77 14 -80C4 -76 -16 -74 -26 -66C-31 -62 -33 -60 -34 -56Z" fill={HAIR} />
      {[-37, 37].map((x) => (
        <g key={x} transform={`translate(${x} -60)`}>
          <path d="M0 0V58" stroke={HAIR} strokeWidth="13" strokeLinecap="round" />
          <path d="M-5 8L5 14M-5 20L5 26M-5 32L5 38" stroke="#5b4438" strokeWidth="2.5" />
          <circle cy="54" r="6" fill="#ffc928" />
        </g>
      ))}
      <path d="M-32 -76C-20 -98 20 -98 32 -76" fill="none" stroke="#e2432e" strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  gele: (
    <>
      <path d="M-35 -60C-66 -84 -58 -122 -22 -118C-6 -138 34 -136 42 -112C66 -108 60 -78 35 -60C22 -80 -20 -82 -35 -60Z" fill="#7b2a86" />
      <path d="M-22 -118C-8 -106 -2 -92 -4 -76M42 -112C24 -106 12 -92 10 -76M-52 -96C-38 -94 -26 -86 -20 -75" fill="none" stroke="#5a1b64" strokeWidth="4" strokeLinecap="round" />
      <path d="M-30 -68C-18 -82 18 -82 30 -68" fill="none" stroke="#ffc928" strokeWidth="5" />
    </>
  ),
  fila: (
    <>
      <path d="M-33 -58C-34 -66 -32 -76 -30 -80L30 -80C32 -76 34 -66 33 -58L29 -70L-29 -70Z" fill={HAIR} />
      <path d="M-32 -74L-28 -104C-10 -112 18 -112 36 -100L32 -74C12 -82 -12 -82 -32 -74Z" fill="#ffffff" />
      <path d="M-31 -82C-12 -90 12 -90 33 -82" fill="none" stroke="#e2432e" strokeWidth="5" />
    </>
  ),
  bun: (
    <>
      <circle cx="0" cy="-108" r="19" fill={HAIR} />
      <path d="M-33 -52C-38 -100 38 -100 33 -52C31 -66 26 -76 16 -80C6 -84 -8 -84 -16 -80C-26 -76 -31 -66 -33 -52Z" fill={HAIR} />
      <path d="M-22 -80L-12 -93M-7 -84L-3 -95M8 -84L5 -95M22 -80L13 -93" stroke="#5b4438" strokeWidth="2.5" />
      <path d="M-14 -96C-6 -90 6 -90 14 -96" stroke="#2fb5a5" strokeWidth="6" fill="none" strokeLinecap="round" />
    </>
  ),
  cap: (
    <>
      <path d="M-33 -58C-34 -66 -32 -76 -30 -80L30 -80C32 -76 34 -66 33 -58L29 -70L-29 -70Z" fill={HAIR} />
      <path d="M-34 -74C-36 -114 34 -116 34 -74Z" fill="#1f9d6b" />
      <path d="M10 -103C26 -100 34 -90 34 -74L16 -74C18 -86 16 -96 10 -103Z" fill="#17211d" opacity=".18" />
      <path d="M-34 -76C-20 -84 26 -84 50 -70C54 -66 50 -63 44 -65C24 -73 -14 -73 -34 -68Z" fill="#14704b" />
    </>
  ),
  hijab: (
    <path d="M0 -106C-48 -106 -46 -50 -44 -22C-43 6 -58 20 -62 34C-30 52 30 52 62 34C58 20 43 6 44 -22C46 -50 48 -106 0 -106ZM0 -84C22 -84 28 -66 26 -46C24 -22 12 -8 0 -8C-12 -8 -24 -22 -26 -46C-28 -66 -22 -84 0 -84Z" fill="#2350b8" fillRule="evenodd" />
  ),
};

const MOUTHS = {
  smile: (
    <>
      <path d="M-13 -24C-8 -13 8 -13 13 -24C6 -22 -6 -22 -13 -24Z" fill="#fff" />
      <path d="M-13 -24C-8 -13 8 -13 13 -24" fill="none" stroke="#4a1f18" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  calm: <path d="M-10 -20C-4 -15 5 -15 11 -21" fill="none" stroke="#4a1f18" strokeWidth="3.4" strokeLinecap="round" />,
};

// skin, skin in shadow, shirt, shirt in shadow
export const SELLERS = {
  male: { colors: ['#8a5230', '#6b3c21', '#f4f6f4', '#cfd9d6'], hair: 'afro', apron: '#0f4a3c', mouth: 'smile' },
  female: { colors: ['#8a5230', '#6b3c21', '#f4f6f4', '#cfd9d6'], hair: 'braids', apron: '#0f4a3c', mouth: 'smile', lashes: true },
  tunde: { colors: ['#6e3f26', '#532d1a', '#e58a2b', '#b9661a'], hair: 'gele', glasses: true, mouth: 'calm' },
  chidi: { colors: ['#5c3420', '#452414', '#2b2f4a', '#1b1e33'], hair: 'fila', apron: '#ffffff', mouth: 'calm' },
  bola: { colors: ['#9a6039', '#774625', '#e2432e', '#b42f1e'], hair: 'bun', mouth: 'smile' },
  emeka: { colors: ['#7a4729', '#5b321b', '#ffc928', '#d9a30e'], hair: 'cap', mouth: 'smile' },
  aisha: { colors: ['#8f5733', '#6f3f23', '#7b2a86', '#5a1b64'], hair: 'hijab', mouth: 'calm' },
};

export const Seller = memo(function Seller({ who, arms = true }) {
  const avatar = useContext(AvatarContext); // 'you' is drawn as the student's own character
  const s = SELLERS[who === 'you' ? avatar : who] || SELLERS.bola;
  const [skin, shade, top, topShade] = s.colors;
  return (
    <g>
      <path d="M-66 112C-68 40 -46 14 -16 6L16 6C46 14 68 40 66 112Z" fill={top} />
      <path d="M66 112C68 40 46 14 16 6L8 6C30 30 40 70 38 112Z" fill={topShade} />
      <path d="M-15 -20L15 -20L17 9C8 20 -8 20 -17 9Z" fill={shade} />
      {s.apron && (
        <>
          <path d="M-34 112L-30 42C-14 50 14 50 30 42L34 112Z" fill={s.apron} />
          <path d="M-30 43L-20 9M30 43L20 9" stroke={s.apron} strokeWidth="7" />
        </>
      )}
      <ellipse cx="-34" cy="-48" rx="7" ry="10" fill={shade} />
      <ellipse cx="34" cy="-48" rx="7" ry="10" fill={shade} />
      <path d="M-33 -60C-33 -92 33 -92 33 -60C34 -28 18 -6 0 -6C-18 -6 -34 -28 -33 -60Z" fill={skin} />
      <path d="M33 -60C34 -28 18 -6 0 -6C14 -16 24 -36 22 -78C29 -74 33 -68 33 -60Z" fill={shade} opacity=".55" />
      {HAIRSTYLES[s.hair]}
      <ellipse cx="-13" cy="-47" rx="3.8" ry="5" fill={DARK} />
      <ellipse cx="13" cy="-47" rx="3.8" ry="5" fill={DARK} />
      <path d="M-20 -58C-16 -62 -10 -62 -7 -59M20 -58C16 -62 10 -62 7 -59" stroke={DARK} strokeWidth="3.2" fill="none" strokeLinecap="round" />
      {s.lashes && <path d="M-17 -50L-22 -53M17 -50L22 -53" stroke={DARK} strokeWidth="2.6" strokeLinecap="round" />}
      <path d="M-6 -34C-3 -30 3 -30 6 -34" stroke={shade} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      {MOUTHS[s.mouth]}
      {s.glasses && (
        <g fill="none" stroke="#2a2a2a" strokeWidth="2.6">
          <circle cx="-13" cy="-47" r="10" />
          <circle cx="13" cy="-47" r="10" />
          <path d="M-3 -47H3" />
        </g>
      )}
      {arms && (
        <>
          <path d="M-56 50C-66 76 -62 100 -42 112" stroke={topShade} strokeWidth="22" fill="none" strokeLinecap="round" />
          <path d="M56 50C66 76 62 100 42 112" stroke={topShade} strokeWidth="22" fill="none" strokeLinecap="round" />
        </>
      )}
    </g>
  );
});

// A seller's face on a round badge, for lists.
export function Face({ who, size = 40 }) {
  return (
    <svg className="md-face" viewBox="-66 -132 132 132" width={size} height={size} aria-hidden="true">
      <circle cx="0" cy="-66" r="66" fill={who === 'you' ? '#ffc928' : '#bfe3e6'} />
      <clipPath id={`md-face-${who}`}><circle cx="0" cy="-66" r="66" /></clipPath>
      <g clipPath={`url(#md-face-${who})`}><g transform="translate(0 -14) scale(.86)"><Seller who={who} arms={false} /></g></g>
    </svg>
  );
}

const OUTFITS = [
  { skin: '#7a4729', top: '#ffc928', bottom: '#23375f' },
  { skin: '#5c3420', top: '#2fb5a5', bottom: '#7b2a86', wrapper: true, scarf: '#e58a2b' },
  { skin: '#8a5230', top: '#ffffff', bottom: '#0f4a3c', pupil: true },
  { skin: '#6e3f26', top: '#e2432e', bottom: '#2b2f4a' },
  { skin: '#9a6039', top: '#7b2a86', bottom: '#ffc928', wrapper: true, scarf: '#e58a2b' },
  { skin: '#5c3420', top: '#cfe3f5', bottom: '#5a4634' },
  { skin: '#7a4729', top: '#e2432e', bottom: '#2350b8', wrapper: true, scarf: '#ffc928' },
  { skin: '#8a5230', top: '#1f9d6b', bottom: '#3b3f46' },
];

// front: facing us on the way home. bag: they bought something.
export const Walker = memo(function Walker({ look, front, walking, bag, happy }) {
  const o = OUTFITS[look % OUTFITS.length];
  const step = (side) => `md-leg ${side}${walking ? ' on' : ''}`;
  return (
    <g>
      <ellipse cx="6" cy="0" rx="34" ry="7" fill="#7a3218" opacity=".45" />
      {o.wrapper ? (
        <>
          <path className={step('l')} d="M-8 -30V-5" stroke={o.skin} strokeWidth="9" strokeLinecap="round" />
          <path className={step('r')} d="M10 -30V-5" stroke={o.skin} strokeWidth="9" strokeLinecap="round" />
          <path d="M-20 -86H20L27 -12H-25Z" fill={o.bottom} />
          <path d="M4 -86H20L27 -12H12Z" fill="#17211d" opacity=".18" />
          <path d="M-23 -34H25M-22 -48H23" stroke="#fff" strokeOpacity=".5" strokeWidth="4" />
        </>
      ) : (
        <>
          <g className={step('l')}>
            <path d="M-11 -84L-13 -8" stroke={o.bottom} strokeWidth="19" />
            <path d="M-20 -4H-6" stroke="#17211d" strokeWidth="9" strokeLinecap="round" />
          </g>
          <g className={step('r')}>
            <path d="M11 -84L14 -8" stroke={o.bottom} strokeWidth="19" />
            <path d="M8 -4H22" stroke="#17211d" strokeWidth="9" strokeLinecap="round" />
          </g>
        </>
      )}
      <path d="M-24 -118Q-34 -98 -32 -76M24 -118Q36 -98 32 -78" stroke={o.skin} strokeWidth="10" fill="none" strokeLinecap="round" />
      <path d="M-9 -138H9V-122H-9Z" fill={o.skin} />
      <path d="M-23 -78L-25 -110Q-25 -128 -8 -130H8Q25 -128 25 -110L23 -78Z" fill={o.top} />
      <path d="M8 -130Q25 -128 25 -110L23 -78H9Z" fill="#17211d" opacity=".14" />
      <path d="M-26 -112L-31 -98M26 -112L32 -98" stroke={o.top} strokeWidth="15" strokeLinecap="round" />
      <ellipse cx="0" cy="-153" rx="17" ry="20" fill={o.skin} />
      {front ? (
        <>
          {o.pupil && <path d="M-15 -127V-88M15 -127V-88" stroke="#e2432e" strokeWidth="6" />}
          {o.wrapper
            ? <path d="M-19 -156C-34 -172 -20 -192 -2 -185C22 -194 32 -170 19 -156C10 -164 -10 -164 -19 -156Z" fill={o.scarf} />
            : <path d="M-18 -152C-20 -181 20 -181 18 -152C15 -162 10 -165 0 -165C-10 -165 -15 -162 -18 -152Z" fill={HAIR} />}
          <circle cx="-7" cy="-152" r="2.3" fill={DARK} />
          <circle cx="7" cy="-152" r="2.3" fill={DARK} />
          <path d={happy ? 'M-6 -143Q0 -138 6 -143' : 'M-5 -140Q0 -144 5 -140'} fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </>
      ) : (
        <>
          {o.pupil && (
            <>
              <rect x="-19" y="-124" width="38" height="44" rx="9" fill="#e2432e" />
              <path d="M-12 -102H12V-86H-12Z" fill="#b42f1e" />
            </>
          )}
          {o.wrapper ? (
            <>
              <path d="M-19 -148C-36 -166 -22 -190 -2 -184C22 -194 34 -166 19 -148C8 -140 -8 -140 -19 -148Z" fill={o.scarf} />
              <path d="M-12 -178Q-2 -166 0 -146M16 -178Q8 -166 4 -150" stroke="#17211d" strokeOpacity=".22" strokeWidth="3" fill="none" />
            </>
          ) : <path d="M-18 -152C-20 -180 20 -180 18 -152C14 -141 -14 -141 -18 -152Z" fill={HAIR} />}
        </>
      )}
      {bag && (
        <g transform="translate(36 -48)">
          <path d="M-14 -30H14L17 0H-17Z" fill="#fff" />
          <path d="M5 -30H14L17 0H7Z" fill="#cfd9d6" />
          <path d="M-7 -30Q0 -46 7 -30" fill="none" stroke="#fff" strokeWidth="3" />
        </g>
      )}
    </g>
  );
});
export const LOOKS = OUTFITS.length;
