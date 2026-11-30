// A drawn Dutch canal house for the huis/thuis tour (ContrastVideo, kind "tour").
// One street scene (1600×1000 units); each beat of the tour is a "shot": the camera moves
// between them and the street changes (door opens, the front opens up to show the stairs,
// evening falls and everyone cycles home, labels for huis / thuis / naar huis).
import { Easing, interpolate } from "remotion";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const ease = { ...clamp, easing: Easing.inOut(Easing.cubic) };

export const CAMERAS = {
  facade: { x: 800, y: 470, z: 1.0 },
  door: { x: 800, y: 700, z: 2.3 },
  stairs: { x: 800, y: 610, z: 1.75 },
  bikes: { x: 800, y: 600, z: 1.05 },
  wrap: { x: 800, y: 520, z: 0.95 },
};
const EVENING = { bikes: 1, wrap: 1 };

const mix = (a, b, k) => a + (b - a) * k;
function mixColour(a, b, k) {
  const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(mix(v, y[i], k))).join(",")})`;
}

/**
 * shot / prev: this beat's shot and the one before it; t: frames into this beat.
 * Colours of the three topic words come in `colours` ({ huis, thuis, "naar huis" }).
 */
export function HouseArt({ shot, prev, t, fps, colours }) {
  const s = (x) => x * fps;
  const k = prev && prev !== shot ? interpolate(t, [0, s(0.9)], [0, 1], ease) : 1;
  const A = CAMERAS[prev ?? shot];
  const B = CAMERAS[shot];
  const cam = { x: mix(A.x, B.x, k), y: mix(A.y, B.y, k), z: mix(A.z, B.z, k) };
  const eve = mix(EVENING[prev ?? shot] ?? 0, EVENING[shot] ?? 0, k);

  // Door: knocks, then swings open; stays open while we are inside.
  const open = shot === "door" ? interpolate(t, [s(2.0), s(2.8)], [0, 1], ease) : shot === "stairs" ? 1 : 0;
  const knock = shot === "door" ? t / fps : -1;
  // The front of the house opens up to show the stairs.
  const cut = shot === "stairs" ? interpolate(t, [s(0.4), s(1.3)], [0, 1], ease) : prev === "stairs" ? interpolate(t, [0, s(0.6)], [1, 0], ease) : 0;
  const lit = eve > 0.5;

  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mixColour("#9fd0f2", "#f29a6b", eve)} />
          <stop offset="1" stopColor={mixColour("#e4f2fb", "#fbd9a8", eve)} />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#ffe9a8" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffe9a8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="1600" height="1000" fill="url(#sky)" />
      <g transform={`translate(800 500) scale(${cam.z}) translate(${-cam.x} ${-cam.y})`}>
        <circle cx={mix(1250, 1180, eve)} cy={mix(150, 330, eve)} r={70} fill={mixColour("#fff4c2", "#ffb36b", eve)} />
        <Cloud x={((t / fps) * 6 + 260) % 1900 - 200} y={120} />
        <Cloud x={((t / fps) * 4 + 1100) % 1900 - 200} y={60} s={0.7} />

        {/* the street */}
        <rect x="-600" y="820" width="2800" height="30" fill="#cbbfae" />
        <rect x="-600" y="850" width="2800" height="90" fill="#8f8780" />
        {Array.from({ length: 60 }, (_, i) => (
          <line key={i} x1={-600 + i * 48} y1="850" x2={-600 + i * 48} y2="940" stroke="#7d756e" strokeWidth="3" />
        ))}
        <rect x="-600" y="940" width="2800" height="200" fill={mixColour("#4f86ab", "#5a6f8f", eve)} />
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={`M ${-500 + i * 200 + ((t / fps) * 10) % 200} 975 q 25 -10 50 0 t 50 0`} stroke="#ffffff" strokeOpacity="0.35" strokeWidth="4" fill="none" />
        ))}

        <Neighbour x={-150} w={380} colour="#4a5168" gable="neck" lit={lit} />
        <Neighbour x={230} w={370} colour="#3f5a4f" gable="bell" lit={lit} />
        <Neighbour x={1000} w={370} colour="#7a5236" gable="neck" lit={lit} />
        <Neighbour x={1370} w={380} colour="#8c6b4f" gable="bell" lit={lit} />

        <Interior show={cut} />
        <g opacity={1 - cut}>
          <Front open={open} lit={lit} eve={eve} />
        </g>
        {knock >= 0 && knock < 1.9 && <Knock t={knock} />}

        {(shot === "bikes" || shot === "wrap") && <Bikes t={t / fps} shot={shot} colours={colours} />}
        {shot === "wrap" && <Labels t={t / fps} colours={colours} />}
      </g>
    </svg>
  );
}

function Cloud({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#ffffff" opacity="0.85">
      <ellipse cx="0" cy="0" rx="90" ry="34" />
      <ellipse cx="60" cy="-20" rx="60" ry="38" />
      <ellipse cx="-50" cy="-12" rx="50" ry="28" />
    </g>
  );
}

function Window({ x, y, w = 130, h = 140, lit, glow, children }) {
  return (
    <g>
      <rect x={x - 8} y={y - 8} width={w + 16} height={h + 16} rx="6" fill="#f4efe4" />
      <rect x={x} y={y} width={w} height={h} fill={lit ? "#ffd57e" : "#35506a"} />
      {!lit && <path d={`M ${x + 12} ${y + h - 20} L ${x + w * 0.55} ${y + 12}`} stroke="#ffffff" strokeOpacity="0.25" strokeWidth="10" />}
      {children}
      <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#f4efe4" strokeWidth="8" />
      <line x1={x} y1={y + h * 0.42} x2={x + w} y2={y + h * 0.42} stroke="#f4efe4" strokeWidth="8" />
      {lit && glow && <circle cx={x + w / 2} cy={y + h / 2} r={w} fill="url(#glow)" opacity="0.5" />}
    </g>
  );
}

/** The houses next door: a gable, two windows a floor. */
function Neighbour({ x, w, colour, gable, lit }) {
  const r = x + w;
  const top = 270;
  const g =
    gable === "bell"
      ? `M ${x} ${top} C ${x} ${top - 70} ${x + w * 0.3} ${top - 60} ${x + w * 0.32} ${top - 120} L ${x + w * 0.32} ${top - 160} Q ${x + w / 2} ${top - 210} ${x + w * 0.68} ${top - 160} L ${x + w * 0.68} ${top - 120} C ${x + w * 0.7} ${top - 60} ${r} ${top - 70} ${r} ${top} Z`
      : `M ${x} ${top} L ${x + w * 0.25} ${top} L ${x + w * 0.25} ${top - 150} L ${x + w * 0.75} ${top - 150} L ${x + w * 0.75} ${top} L ${r} ${top} Z`;
  const ww = w * 0.3;
  return (
    <g>
      <path d={g} fill={colour} />
      <rect x={x} y={top} width={w} height={820 - top} fill={colour} />
      <rect x={x} y={top - 4} width={w} height="8" fill="#ffffff" opacity="0.6" />
      {[320, 470, 640].map((y, i) => (
        <g key={y}>
          <Window x={x + w * 0.13} y={y} w={ww} h={120} lit={lit && (i + x) % 3 !== 0} />
          <Window x={r - w * 0.13 - ww} y={y} w={ww} h={120} lit={lit && i === 1} />
        </g>
      ))}
    </g>
  );
}

/** The front of our house: a stepped gable with a hoisting beam, big windows, a green door. */
function Front({ open, lit, eve }) {
  const steps = "600,240 600,205 640,205 640,170 680,170 680,135 725,135 725,100 875,100 875,135 920,135 920,170 960,170 960,205 1000,205 1000,240";
  return (
    <g>
      <polygon points={steps} fill="#a5523a" />
      <polyline points={steps} fill="none" stroke="#f4efe4" strokeWidth="8" />
      <rect x="600" y="240" width="400" height="580" fill="#a5523a" />
      {Array.from({ length: 19 }, (_, i) => (
        <line key={i} x1="600" y1={270 + i * 30} x2="1000" y2={270 + i * 30} stroke="#8f4431" strokeWidth="2" />
      ))}
      {/* hoisting beam with its hook */}
      <rect x="792" y="80" width="16" height="45" fill="#3b2b22" />
      <rect x="770" y="80" width="60" height="14" fill="#3b2b22" />
      <line x1="822" y1="94" x2="822" y2="150" stroke="#3b2b22" strokeWidth="4" />
      <path d="M 822 150 q 0 14 -12 12" stroke="#3b2b22" strokeWidth="4" fill="none" />
      <circle cx="800" cy="185" r="20" fill={lit ? "#ffd57e" : "#35506a"} stroke="#f4efe4" strokeWidth="7" />

      <Window x={640} y={290} lit={lit} />
      <Window x={830} y={290} lit={false} />
      <Window x={640} y={460} lit={lit} glow>
        {eve > 0.5 && <Person x={705} y={600} opacity={interpolate(eve, [0.5, 1], [0, 1], clamp)} />}
      </Window>
      <Window x={830} y={460} lit={lit}>
        <text x="895" y="590" fontSize="54" textAnchor="middle">🐈</text>
      </Window>
      <Window x={625} y={640} w={115} h={130} lit={lit}>
        <text x="682" y="765" fontSize="58" textAnchor="middle">🪴</text>
      </Window>
      <Window x={865} y={640} w={115} h={130} lit={lit} />

      {/* door with a fanlight; it swings open on its left hinge */}
      <path d="M 760 820 L 760 690 A 40 40 0 0 1 840 690 L 840 820 Z" fill="#f4efe4" />
      <path d="M 766 820 L 766 690 A 34 34 0 0 1 834 690 L 834 820 Z" fill="#ffcf73" opacity={open} />
      <g transform={`translate(766 0) scale(${1 - 0.8 * open} 1) translate(-766 0)`}>
        <rect x="766" y="690" width="68" height="130" fill="#2f5d50" />
        <rect x="776" y="705" width="48" height="45" fill="#3a6f60" />
        <rect x="776" y="762" width="48" height="45" fill="#3a6f60" />
        <circle cx="822" cy="760" r="4" fill="#d8b35a" />
      </g>
      <path d="M 766 690 A 34 34 0 0 1 834 690 Z" fill={lit ? "#ffd57e" : "#35506a"} />
      <text x="800" y="680" fontSize="22" fontWeight="800" textAnchor="middle" fill="#f4efe4">12</text>
      <rect x="745" y="820" width="110" height="12" fill="#d6cbbb" />
      <rect x="735" y="832" width="130" height="12" fill="#c4b8a6" />
    </g>
  );
}

/** Inside: two very steep flights of stairs, someone holding on for dear life. */
function Interior({ show }) {
  if (show <= 0) return null;
  // A flight as a solid sawtooth: n steps from (x0, y0) at the bottom to (x1, y1) at the top.
  const flight = (x0, y0, x1, y1, n) => {
    const dx = (x1 - x0) / n;
    const dy = (y1 - y0) / n;
    const pts = [[x0, y0]];
    for (let i = 0; i < n; i++) pts.push([x0 + i * dx, y0 + (i + 1) * dy], [x0 + (i + 1) * dx, y0 + (i + 1) * dy]);
    pts.push([x1 + 14 * Math.sign(dx), y1], [x0 + 14 * Math.sign(dx), y0 + 30]);
    return <polygon points={pts.map((p) => p.join(",")).join(" ")} fill="#8a5a3c" stroke="#6e4128" strokeWidth="3" strokeLinejoin="round" />;
  };
  return (
    <g opacity={show}>
      <polygon points="600,240 600,205 640,205 640,170 680,170 680,135 725,135 725,100 875,100 875,135 920,135 920,170 960,170 960,205 1000,205 1000,240" fill="#e9d7b8" />
      <rect x="600" y="240" width="400" height="580" fill="#f3e6cc" />
      <rect x="600" y="240" width="400" height="580" fill="none" stroke="#a5523a" strokeWidth="16" />
      {[430, 615].map((y) => (
        <rect key={y} x="600" y={y} width="400" height="14" fill="#8a5a3c" />
      ))}
      {flight(690, 820, 770, 629, 9)}
      <line x1="674" y1="770" x2="756" y2="560" stroke="#3b2b22" strokeWidth="6" strokeLinecap="round" />
      {flight(910, 615, 840, 444, 8)}
      <line x1="926" y1="565" x2="856" y2="380" stroke="#3b2b22" strokeWidth="6" strokeLinecap="round" />
      <Person x={728} y={718} climbing />
      <text x="760" y="640" fontSize="50">😅</text>
      <g transform="translate(880 740)">
        <rect x="-70" y="-38" width="140" height="56" rx="28" fill="#c8102e" />
        <text x="0" y="5" fontSize="32" fontWeight="800" fill="#fff" textAnchor="middle">≈ 60°</text>
      </g>
      <text x="690" y="400" fontSize="48">🖼️</text>
      <line x1="900" y1="240" x2="900" y2="285" stroke="#3b2b22" strokeWidth="3" />
      <circle cx="900" cy="296" r="14" fill="#ffd57e" />
    </g>
  );
}

function Person({ x, y, climbing, opacity = 1 }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity} strokeLinecap="round">
      <circle cx="0" cy="-92" r="17" fill="#f1c7a3" />
      <path d="M -6 -108 q 6 -14 22 -4" stroke="#5a3a24" strokeWidth="8" fill="none" />
      <line x1="0" y1="-75" x2="0" y2="-28" stroke="#c8102e" strokeWidth="18" />
      {climbing ? (
        <>
          <line x1="0" y1="-65" x2="22" y2="-95" stroke="#c8102e" strokeWidth="10" />
          <line x1="0" y1="-28" x2="16" y2="-6" stroke="#2c3e50" strokeWidth="11" />
          <line x1="0" y1="-28" x2="-12" y2="12" stroke="#2c3e50" strokeWidth="11" />
        </>
      ) : (
        <>
          <line x1="0" y1="-65" x2="26" y2="-100" stroke="#c8102e" strokeWidth="10" />
          <line x1="0" y1="-65" x2="-20" y2="-35" stroke="#c8102e" strokeWidth="10" />
        </>
      )}
    </g>
  );
}

/** "Klop klop": two knocks on the door. */
function Knock({ t }) {
  return (
    <g>
      {[0.25, 0.85].map((at, i) => {
        const p = interpolate(t, [at, at + 0.7], [0, 1], clamp);
        if (p <= 0 || p >= 1) return null;
        return (
          <g key={i} opacity={1 - p}>
            <path d={`M ${855 + p * 30} 735 q 12 20 0 40`} stroke="#0b0d11" strokeWidth="4" fill="none" />
            <path d={`M ${870 + p * 45} 725 q 18 30 0 60`} stroke="#0b0d11" strokeWidth="4" fill="none" />
            <text x={880 + p * 40} y={700 - p * 20} fontSize="30" fontWeight="800" fill="#0b0d11">klop!</text>
          </g>
        );
      })}
    </g>
  );
}

function Bike({ x, y, shirt, flip }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="-48" cy="0" r="32" stroke="#1d1f24" strokeWidth="6" fill="none" />
      <circle cx="48" cy="0" r="32" stroke="#1d1f24" strokeWidth="6" fill="none" />
      <path d="M -48 0 L -8 -38 L 48 0 M -8 -38 L 34 -42 L 48 0 M -8 -38 L -16 -58 M 34 -42 L 38 -66" stroke="#2f5d50" strokeWidth="7" fill="none" />
      <line x1="-26" y1="-60" x2="-6" y2="-60" stroke="#1d1f24" strokeWidth="7" />
      <line x1="30" y1="-68" x2="48" y2="-64" stroke="#1d1f24" strokeWidth="7" />
      <line x1="-16" y1="-62" x2="8" y2="-118" stroke={shirt} strokeWidth="18" />
      <line x1="4" y1="-108" x2="40" y2="-68" stroke={shirt} strokeWidth="10" />
      <path d="M -16 -60 L 10 -30 L 0 0" stroke="#2c3e50" strokeWidth="11" fill="none" />
      <circle cx="12" cy="-138" r="17" fill="#f1c7a3" />
    </g>
  );
}

/** Five o'clock: everyone cycles home, left to right. In the wrap one rider carries the "naar huis" label. */
function Bikes({ t, shot, colours }) {
  if (shot === "wrap") {
    const x = interpolate(t, [0, 4.5], [140, 560], { ...clamp, easing: Easing.out(Easing.quad) });
    const p = interpolate(t, [3.0, 3.5], [0, 1], clamp);
    return (
      <g>
        <Bike x={x} y={905} shirt="#e07a22" />
        <g opacity={p} transform={`translate(${x} ${905 - 230 - (1 - p) * 20})`}>
          <Pill text="naar huis" colour={colours["naar huis"]} />
        </g>
      </g>
    );
  }
  const riders = [
    { at: 0.0, v: 330, shirt: "#e07a22" },
    { at: 0.9, v: 290, shirt: "#2f7fe0" },
    { at: 1.6, v: 360, shirt: "#1a9e58" },
    { at: 2.6, v: 310, shirt: "#c8102e" },
    { at: 3.4, v: 340, shirt: "#6b4fa0" },
  ];
  return (
    <g>
      {riders.map((r, i) => (
        <Bike key={i} x={-300 + (t - r.at) * r.v} y={i % 2 ? 912 : 898} shirt={r.shirt} />
      ))}
      <g transform="translate(1160 640)">
        <rect x="-8" y="0" width="16" height="190" fill="#3b2b22" />
        <circle cx="0" cy="0" r="58" fill="#f4efe4" stroke="#3b2b22" strokeWidth="8" />
        <line x1="0" y1="0" x2="0" y2="-38" stroke="#0b0d11" strokeWidth="7" strokeLinecap="round" />
        <line x1="0" y1="0" x2="26" y2="0" stroke="#0b0d11" strokeWidth="7" strokeLinecap="round" transform="rotate(60)" />
        <text x="0" y="100" fontSize="34" fontWeight="800" textAnchor="middle" fill="#0b0d11">17:00</text>
      </g>
    </g>
  );
}

function Pill({ text, colour, size = 76 }) {
  const w = text.length * size * 0.56 + size;
  return (
    <g>
      <rect x={-w / 2} y={-size * 0.8} width={w} height={size * 1.25} rx={size * 0.62} fill={colour} stroke="#ffffff" strokeWidth="6" />
      <text x="0" y={size * 0.12} fontSize={size} fontWeight="800" fontStyle="italic" textAnchor="middle" fill="#ffffff">{text}</text>
    </g>
  );
}

/** The wrap: huis on the building, thuis at the person in the window (naar huis rides along on the bike). */
function Labels({ t, colours }) {
  const pop = (at) => interpolate(t, [at, at + 0.45], [0, 1], { ...clamp, easing: Easing.out(Easing.back(2)) });
  const a = pop(0.8);
  const b = pop(1.9);
  return (
    <g>
      <g opacity={Math.min(1, a * 2)} transform={`translate(1120 190) scale(${a})`}>
        <Pill text="huis" colour={colours.huis} />
      </g>
      <line x1="1050" y1="215" x2={mix(1050, 1000, a)} y2={mix(215, 250, a)} stroke={colours.huis} strokeWidth="8" opacity={a} strokeLinecap="round" />
      <g opacity={Math.min(1, b * 2)} transform={`translate(470 470) scale(${b})`}>
        <Pill text="thuis" colour={colours.thuis} />
      </g>
      <line x1="560" y1="500" x2={mix(560, 640, b)} y2={mix(500, 530, b)} stroke={colours.thuis} strokeWidth="8" opacity={b} strokeLinecap="round" />
    </g>
  );
}
