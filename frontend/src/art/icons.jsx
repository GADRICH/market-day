// Small drawings for news, weather, upgrades and badges, all on a 64 x 64 grid.

const INK = '#17211d';
const R = '#e2432e', R2 = '#b42f1e', Y = '#ffc928', Y2 = '#d9a30e', B = '#2350b8', B2 = '#173a8c', G = '#1f9d6b', G2 = '#14704b';
const W = '#ffffff', W2 = '#c9d6da', BR = '#a4683a', BR2 = '#6d4022';

const line = (d, stroke, w = 5, more) => <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" {...more} />;
const sunRays = 'M32 4V11M32 53V60M4 32H11M53 32H60M12 12L17 17M47 47L52 52M52 12L47 17M17 47L12 52';
const naira = (x, y, s, color) => line(`M${x - 5 * s} ${y + 7 * s}V${y - 7 * s}L${x + 5 * s} ${y + 7 * s}V${y - 7 * s}M${x - 8 * s} ${y - 2 * s}H${x + 8 * s}M${x - 8 * s} ${y + 2.5 * s}H${x + 8 * s}`, color, 2.2 * s);
const coin = (x, y) => (
  <g key={`${x}-${y}`}><ellipse cx={x} cy={y + 4} rx="12" ry="5" fill={Y2} /><ellipse cx={x} cy={y} rx="12" ry="5" fill={Y} /></g>
);

const ART = {
  // Weather
  sunny: <><circle cx="32" cy="32" r="14" fill={Y} />{line(sunRays, Y)}</>,
  hot: <><circle cx="32" cy="32" r="16" fill="#ff8a2b" /><circle cx="32" cy="32" r="10" fill={Y} />{line(sunRays, '#ff8a2b', 6)}</>,
  rainy: <><path d="M16 38C2 38 2 20 16 20C18 6 40 4 44 18C60 16 62 38 48 38Z" fill="#dfe9ec" /><path d="M44 18C60 16 62 38 48 38H36C48 36 50 26 44 18Z" fill="#a9bcc4" />{line('M20 46L16 56M33 46L29 56M46 46L42 56', '#6fb7e8')}</>,

  // News
  FUEL_SPIKE: <><path d="M10 58V12Q10 6 16 6H34Q40 6 40 12V58Z" fill={R} /><path d="M31 6H34Q40 6 40 12V58H31Z" fill={R2} /><path d="M16 13H34V27H16Z" fill={W} /><path d="M6 56H44V61H6Z" fill={INK} />{line('M40 34H46Q49 34 49 38V46Q49 50 53 50Q56 50 56 46V24L48 15', INK, 4)}</>,
  SUPPLIER_DISCOUNT: <><path d="M8 30L30 8H54V32L32 54Z" fill={G} /><path d="M54 8V32L32 54L27 49Z" fill={G2} /><circle cx="45" cy="17" r="4.5" fill={W} />{line('M25 40L38 27', W)}<circle cx="24" cy="29" r="3.2" fill={W} /><circle cx="39" cy="39" r="3.2" fill={W} /></>,
  SALARY_DAY: <><path d="M6 20H58V50H6Z" fill={G2} transform="rotate(-7 32 34)" /><path d="M6 18H58V48H6Z" fill={G} /><circle cx="32" cy="33" r="11" fill="#d5f0df" />{naira(32, 33, 1, G2)}</>,
  FESTIVAL: <><path d="M16 26L22 58H42L48 26Z" fill={R} /><path d="M38 26H48L42 58H34Z" fill={R2} />{line('M17 28L25 57M30 28L25 57M30 28L38 57M46 28L38 57', Y, 3)}<ellipse cx="32" cy="25" rx="18" ry="7" fill="#f3e3c4" />{line('M8 6L25 21M56 6L39 21', BR)}</>,
  ROAD_WORKS: <><path d="M26 6H38L50 52H14Z" fill="#ff7a1f" /><path d="M33 6H38L50 52H40Z" fill="#d65f0d" /><path d="M22.500 20H41.500L44 30H20ZM17 41H47L49 49H15Z" fill={W} /><path d="M6 51H58V58H6Z" fill={INK} /></>,
  RUMOUR: <><rect x="8" y="8" width="26" height="50" rx="5" fill={INK} /><path d="M12 14H30V49H12Z" fill="#bfe3e6" /><path d="M24 12H56Q60 12 60 16V34Q60 38 56 38H42L34 46V38H28Q24 38 24 34V16Q24 12 28 12Z" fill={R} />{line('M42 18V27', W)}<circle cx="42" cy="33" r="2.8" fill={W} /></>,
  NEW_PHONE: <><rect x="17" y="4" width="30" height="56" rx="6" fill={INK} /><path d="M21 11H43V50H21Z" fill="#bfe3e6" /><path d="M43 11V50H34Z" fill="#8fc6cf" /><path d="M34 16L25 33H31L29 45L39 27H33Z" fill={Y} /><circle cx="32" cy="55" r="2" fill={W} /></>,
  // Week 2
  SUBSTITUTE: <><path d="M4 22H29V56H4Z" fill={B} /><path d="M35 22H60V56H35Z" fill={G} /><path d="M2 12H31V24H2Z" fill={R} /><path d="M33 12H62V24H33Z" fill={Y} /><path d="M11 36H22V56H11Z" fill={W} /><path d="M42 36H53V56H42Z" fill={W} /></>,
  FEW_CHOICES: <><path d="M8 22H56V58H8Z" fill={BR} /><path d="M4 10H60V24H4Z" fill={R} /><path d="M14 28H50V58H14Z" fill="#8a9690" />{line('M14 35H50M14 42H50M14 49H50', '#6d7a74', 3)}</>,
  PRICE_CAP: <><path d="M4 6H60V16H4Z" fill={R} />{line('M32 56V26M20 37L32 24L44 37', G, 7)}</>,
  PRICE_FLOOR: <><path d="M4 48H60V58H4Z" fill={R} />{line('M32 8V38M20 27L32 40L44 27', G, 7)}</>,
  TAX: <><path d="M12 4H52V60L45 54L38 60L32 54L26 60L19 54L12 60Z" fill={W} />{line('M20 16H44M20 26H36', '#8a9690', 4)}<circle cx="38" cy="41" r="11" fill={R} />{naira(38, 41, 1, W)}</>,
  SUBSIDY: <><path d="M8 34L32 24L56 34V54L32 62L8 54Z" fill={Y} /><path d="M32 43L56 34V54L32 62Z" fill={Y2} /><circle cx="32" cy="16" r="13" fill={G} />{naira(32, 16, 1, W)}</>,
  black_market: <><path d="M10 26H54V60H10Z" fill={BR} /><path d="M4 12H60V28H4Z" fill={INK} /><path d="M20 34H44V48H20Z" fill={Y} />{line('M14 6L50 58', R, 6)}</>,
  // Week 3
  HELPERS: <><circle cx="22" cy="17" r="10" fill={BR} /><path d="M6 58V44Q6 31 22 31Q38 31 38 44V58Z" fill={B} /><circle cx="46" cy="24" r="8" fill={BR2} /><path d="M36 58V46Q38 36 47 36Q59 36 59 48V58Z" fill={Y} /></>,
  LOAN: <><path d="M4 24L32 6L60 24Z" fill={B} /><path d="M8 27H56V32H8Z" fill={W} /><path d="M12 32H20V50H12ZM28 32H36V50H28ZM44 32H52V50H44Z" fill={W} /><path d="M6 50H58V58H6Z" fill={B2} /></>,
  BULK_PRICE: <><path d="M4 34H31V60H4Z" fill={BR} /><path d="M33 34H60V60H33Z" fill={BR2} /><path d="M18 6H46V32H18Z" fill={BR} />{line('M32 6V16M17 34V44M47 34V44', Y, 5)}</>,
  BIG_ORDER: <><circle cx="23" cy="38" r="15" fill="none" stroke={Y} strokeWidth="6" /><circle cx="42" cy="38" r="15" fill="none" stroke={Y2} strokeWidth="6" /><path d="M16 8H30L34 14L23 24L12 14Z" fill="#bfe3e6" /></>,
  THIEVES: <><circle cx="32" cy="32" r="25" fill={BR} /><path d="M7 30Q8 6 32 6Q56 6 57 30Z" fill={INK} /><path d="M8 27H56V41Q44 45 32 38Q20 45 8 41Z" fill={INK} /><circle cx="22" cy="34" r="4" fill={W} /><circle cx="42" cy="34" r="4" fill={W} /></>,
  ADVERT: <><path d="M8 24H54V58H8Z" fill={R} />{line('M16 24L48 6', '#8a9690', 4)}<circle cx="22" cy="41" r="10" fill={INK} /><circle cx="22" cy="41" r="4" fill={W} /><path d="M37 32H50V38H37Z" fill={Y} />{line('M38 47H49', W, 4)}</>,
  // Week 4
  GROWTH: <><path d="M6 44H17V60H6ZM22 34H33V60H22ZM38 22H49V60H38Z" fill={G} /><path d="M46 4H60V18" fill="none" stroke={Y} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />{line('M6 32L24 18L34 24L58 6', Y, 6)}</>,
  INFLATION: <><circle cx="26" cy="38" r="22" fill={Y} />{naira(26, 38, 1.7, BR2)}{line('M54 40V8M46 17L54 7L62 17', R, 5)}</>,
  WEAK_NAIRA: <><circle cx="22" cy="24" r="18" fill={G} />{naira(22, 24, 1.4, W)}{line('M52 6V38M43 28L52 39L61 28', R, 5)}<path d="M8 50H56V58H8Z" fill="#8a9690" /></>,
  RATE_RISE: <><path d="M4 26L30 10L56 26Z" fill={B} /><path d="M8 29H52V34H8Z" fill={W} /><path d="M11 34H18V50H11ZM26 34H33V50H26ZM41 34H48V50H41Z" fill={W} /><path d="M6 50H54V58H6Z" fill={B2} /><circle cx="50" cy="16" r="13" fill={Y} />{line('M45 21L55 11', INK, 3)}<circle cx="46" cy="12" r="2.4" fill={INK} /><circle cx="54" cy="20" r="2.4" fill={INK} /></>,
  LAYOFFS: <><path d="M4 58V30L20 38V28L36 38V12H46V58Z" fill="#8a9690" /><path d="M46 28H60V58H46Z" fill="#6d7a74" /><path d="M10 45H18V52H10ZM24 45H32V52H24Z" fill={INK} />{line('M8 10L56 54M56 10L8 54', R, 5)}</>,
  PUBLIC_WORKS: <><path d="M22 20H42L60 60H4Z" fill={INK} />{line('M32 24V31M32 38V46M32 53V59', Y, 4)}<path d="M20 14Q20 2 32 2Q44 2 44 14Z" fill="#ff7a1f" /><path d="M15 13H49V18H15Z" fill="#d65f0d" /></>,
  IMPORTS: <><path d="M4 40H60L52 58H12Z" fill={B} /><path d="M12 24H27V38H12Z" fill={R} /><path d="M29 24H44V38H29Z" fill={Y} /><path d="M20 9H35V22H20Z" fill={G} /><path d="M47 18H56V38H47Z" fill={W} /></>,
  entry: <><path d="M4 26Q32 -8 60 26Z" fill={G} /><path d="M32 9Q50 10 60 26H46Q44 14 32 9Z" fill={G2} /><path d="M32 9Q20 14 20 26H44Q44 14 32 9Z" fill={W} />{line('M32 26V44', '#6d7a74', 4)}<path d="M8 42H56V49H8Z" fill={BR} /><path d="M11 49H53V59H11Z" fill={Y} /></>,
  exit: <>{line('M32 6L14 24M32 6L50 24', '#6d7a74', 3)}<path d="M6 24H58V50H6Z" fill={R} transform="rotate(-4 32 37)" />{line('M23 29L41 45M41 29L23 45', W, 6)}</>,
  calm: <><path d="M4 24Q32 -8 60 24Z" fill={R} /><path d="M32 8Q20 12 20 24H44Q44 12 32 8Z" fill={Y} />{line('M32 24V44', '#6d7a74', 4)}<path d="M8 42H56V49H8Z" fill={BR} /><path d="M11 49H53V59H11Z" fill={B} /></>,

  // Upgrades
  signboard: <>{line('M18 34V60M46 34V60', BR2)}<path d="M4 8H60V38H4Z" fill={R} /><path d="M46 8H60V38H50Z" fill={R2} />{line('M13 18H51M20 28H44', W)}</>,
  quality: <>{line('M40 26L55 5', BR, 6)}<ellipse cx="31" cy="28" rx="26" ry="8" fill="#f7e2ae" /><path d="M5 28H57Q55 56 38 58H24Q7 56 5 28Z" fill={W} /><path d="M42 28H57Q55 56 38 58H32Q42 48 42 28Z" fill={W2} />{line('M5 28Q31 41 57 28', B, 4)}</>,
  packaging: <><path d="M8 20L32 10L56 20V48L32 59L8 48Z" fill={Y} /><path d="M32 31L56 20V48L32 59Z" fill={Y2} /><path d="M8 20L32 10L56 20L32 31Z" fill="#ffe08a" /><path d="M15 32L25 36V46L15 42Z" fill={R} /></>,
  cooler: <><path d="M7 26H57V57H7Z" fill={B} /><path d="M44 26H57V57H44Z" fill={B2} /><path d="M4 15H60V28H4Z" fill={W} /><path d="M44 15H60V28H44Z" fill={W2} />{line('M20 14Q32 0 44 14', '#6d7a74', 4)}{line('M16 40H34', '#a9c4f5')}</>,

  // Badges
  first_profit: <><path d="M5 18H59V48H5Z" fill={G} /><path d="M46 18H59V48H46Z" fill={G2} /><circle cx="32" cy="33" r="11" fill="#d5f0df" />{naira(32, 33, 1, G2)}</>,
  sold_out: <><path d="M4 36H60L50 52H14Z" fill={W} /><path d="M42 36H60L50 52H36Z" fill={W2} />{line('M4 36H60', B, 4)}<path d="M9 10H55V29H9Z" fill={R} transform="rotate(-5 32 20)" />{line('M18 21H46', W, 5, { transform: 'rotate(-5 32 20)' })}</>,
  zero_waste: <>{line('M32 10V52M18 56H46M10 18H54', BR2)}<path d="M2 38H20Q19 47 11 47Q3 47 2 38ZM44 38H62Q61 47 53 47Q45 47 44 38Z" fill={Y} />{line('M11 19L4 37M11 19L18 37M53 19L46 37M53 19L60 37', '#6d7a74', 2.5)}<circle cx="32" cy="10" r="5" fill={R} /></>,
  market_leader: <>{line('M17 13H7Q7 29 19 30M47 13H57Q57 29 45 30', Y2)}<path d="M15 6H49V22Q49 40 32 41Q15 40 15 22Z" fill={Y} /><path d="M39 6H49V22Q49 38 36 41Q41 32 39 6Z" fill={Y2} /><path d="M28 40H36V50H28Z" fill={Y2} /><path d="M18 50H46V59H18Z" fill={BR2} /></>,
  investor: <><path d="M8 60V40H20V60ZM26 60V28H38V60ZM44 60V14H56V60Z" fill={B} /><path d="M15 60V40H20V60ZM33 60V28H38V60ZM51 60V14H56V60Z" fill={B2} />{line('M7 28L24 16L33 19L44 6', G, 4)}</>,
  survivor: <><path d="M6 12H58V58H6Z" fill={W} /><path d="M6 12H58V25H6Z" fill={R} />{line('M19 6V17M45 6V17', INK)}{line('M20 42L29 50L45 33', G, 7)}</>,
  doubled: <>{[54, 47].map((y) => coin(17, y))}{[54, 47, 40, 33, 26, 19].map((y) => coin(46, y))}</>,
  big_day: <><path d="M32 4L40 23L60 25L45 39L50 59L32 48L14 59L19 39L4 25L24 23Z" fill={Y} /><path d="M32 4L40 23L60 25L45 39L50 59L32 48Z" fill={Y2} opacity=".55" /></>,

  // Learning
  idea: <><path d="M4 12Q20 6 32 14V56Q20 48 4 54Z" fill={W} /><path d="M60 12Q44 6 32 14V56Q44 48 60 54Z" fill={W2} />{line('M11 22Q19 19 26 23M11 32Q19 29 26 33M38 23Q45 19 53 22M38 33Q45 29 53 32', B, 3)}</>,
  coach: <><path d="M4 8H60V44H4Z" fill={BR2} /><path d="M8 12H56V40H8Z" fill="#17302a" />{line('M15 33L26 23L34 28L48 17', Y, 4)}{line('M20 44L14 60M44 44L50 60', BR2)}</>,
  soundOn: <><path d="M8 24H18L34 10V54L18 40H8Z" fill="currentColor" />{line('M43 22Q51 32 43 42M51 14Q64 32 51 50', 'currentColor')}</>,
  soundOff: <><path d="M8 24H18L34 10V54L18 40H8Z" fill="currentColor" />{line('M44 24L58 40M58 24L44 40', 'currentColor')}</>,
};

export function Icon({ name, size = 40 }) {
  if (!ART[name]) return null;
  return <svg className="md-icon" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">{ART[name]}</svg>;
}

// What a stall sells: a tray of puff-puff, zobo or chargers.
export const ICON_NAMES = Object.keys(ART);
