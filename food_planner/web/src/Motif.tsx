// The pictures behind `motifOf`: flat shapes on a 100 × 100 field, light from
// the upper left, no outlines. Each stands on its own tone — the `tone-…`
// classes in app.css — and is bled off the edge of a tile or set whole into a
// small square.
import type { ReactNode } from "react";
import type { Motif } from "./motif.ts";

/** A rounded stroke, which is what half the stems and highlights are. */
const line = (d: string, stroke: string, width = 4) => (
  <path d={d} stroke={stroke} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
);

const BOWL = "M4 50h92c0 26-18 44-46 44S4 76 4 50z";

const SHAPES: Record<Motif, ReactNode> = {
  apple: (
    <>
      <path d="M50 30c-10-8-40-8-40 22 0 24 18 42 30 42 5 0 7-2 10-2s5 2 10 2c12 0 30-18 30-42 0-30-30-30-40-22z" fill="#c8372d" />
      <path d="M50 30c-10-8-40-8-40 22 0 24 18 42 30 42-14-14-16-46 10-64z" fill="#e25a48" />
      {line("M50 30c0-10 3-16 9-22", "#5b3a1e", 5)}
      <path d="M58 18c6-12 18-14 28-12-2 12-14 18-28 12z" fill="#5d9a45" />
    </>
  ),
  apricot: (
    <>
      <circle cx="50" cy="56" r="39" fill="#f08a2c" />
      <path d="M50 17a39 39 0 0 0 0 78c-20-20-20-58 0-78z" fill="#f9a94f" />
      <circle cx="28" cy="62" r="9" fill="#ef7a5a" opacity=".55" />
      <path d="M50 20c4-14 18-18 32-14-4 14-18 20-32 14z" fill="#5d9a45" />
    </>
  ),
  asparagus: (
    <>
      {[22, 42, 62, 80].map((x, i) => (
        <g key={x} transform={`translate(0 ${i % 2 ? 8 : 0})`}>
          <path d={`M${x - 7} 100V32c0-14 3-22 7-28 4 6 7 14 7 28v68z`} fill={i % 2 ? "#6f9f43" : "#86b455"} />
          <path d={`M${x} 4c4 6 7 14 7 26-6-1-13-5-14-9 1-7 4-13 7-17z`} fill="#4f7a35" />
          <path d={`M${x - 7} 48l7-8 7 8-7 5zM${x - 7} 72l7-8 7 8-7 5z`} fill="#4f7a35" />
        </g>
      ))}
      <path d="M8 80h84v9H8z" fill="#d9694a" />
    </>
  ),
  avocado: (
    <>
      <path d="M50 4c14 0 18 18 26 36s10 56-26 56-34-38-26-56S36 4 50 4z" fill="#3f6b35" />
      <path d="M50 12c10 0 13 15 20 31s8 45-20 45-27-29-20-45 10-31 20-31z" fill="#d6e58e" />
      <circle cx="50" cy="62" r="17" fill="#8a5630" />
      <path d="M40 58c2-5 6-8 11-8" stroke="#b98058" strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  ),
  banana: (
    <>
      <path d="M14 20c2 40 30 66 74 60 4 0 6 6 2 9C54 106 4 76 4 24c0-6 9-9 10-4z" fill="#e3a91c" />
      <path d="M14 20c2 40 30 66 74 60C62 76 34 56 28 16c-1-6-15-4-14 4z" fill="#f7cb45" />
      <path d="M12 8h12l3 10-13 4zM86 79l8-2 2 9-8 4z" fill="#6b4a1f" />
    </>
  ),
  beet: (
    <>
      {line("M48 36C42 24 36 16 28 10M50 36V6M52 36c6-12 12-20 20-26", "#d46a94", 5)}
      <path d="M20 4c10-4 18 4 16 16-12 0-18-6-16-16zM80 4C70 0 62 8 64 20c12 0 18-6 16-16zM50 0c8 6 8 16 0 22-8-6-8-16 0-22z" fill="#5d9a45" />
      <path d="M50 99c-4-10-34-14-34-38 0-18 16-28 34-28s34 10 34 28c0 24-30 28-34 38z" fill="#a82d62" />
      <path d="M50 99c-4-10-34-14-34-38 0-18 16-28 34-28-18 14-18 46 0 66z" fill="#c9457f" />
      {line("M28 56c2-7 7-11 14-12", "#eb8fb6")}
    </>
  ),
  bread: (
    <>
      <path d="M12 40C6 20 26 10 50 10s44 10 38 30c-2 5-4 6-4 10v34c0 5-3 8-8 8H24c-5 0-8-3-8-8V50c0-4-2-5-4-10z" fill="#a5652a" />
      <path d="M20 39c-4-14 12-20 30-20s34 6 30 20c-2 5-5 6-5 11v29c0 3-1 4-4 4H29c-3 0-4-1-4-4V50c0-5-3-6-5-11z" fill="#f0cf94" />
      <g fill="#dcb171">
        <circle cx="38" cy="42" r="3.5" /><circle cx="58" cy="36" r="3" /><circle cx="62" cy="58" r="4" /><circle cx="42" cy="66" r="3" />
      </g>
    </>
  ),
  broccoli: (
    <>
      <path d="M40 54h20l5 34c0 8-30 8-30 0z" fill="#a9cf79" />
      {line("M40 64 24 50M60 64l16-14", "#a9cf79", 10)}
      <circle cx="24" cy="42" r="19" fill="#3f7f3c" /><circle cx="76" cy="42" r="19" fill="#35702f" />
      <circle cx="50" cy="28" r="24" fill="#4c9447" /><circle cx="50" cy="46" r="16" fill="#3f7f3c" />
      <g fill="#79ba62"><circle cx="42" cy="20" r="5" /><circle cx="56" cy="16" r="4" /><circle cx="18" cy="36" r="4" /><circle cx="72" cy="34" r="4" /></g>
    </>
  ),
  cabbage: (
    <>
      <circle cx="50" cy="52" r="42" fill="#5f9440" />
      <path d="M50 94C22 88 14 60 24 34c18 6 28 28 26 60zM50 94c28-6 36-34 26-60-18 6-28 28-26 60z" fill="#7fb257" />
      <path d="M50 94C32 74 32 42 50 22c18 20 18 52 0 72z" fill="#a9d07f" />
      {line("M50 92V38M50 72l-9-11M50 72l9-11M50 57l-7-9M50 57l7-9", "#eaf6d9", 3)}
    </>
  ),
  carrot: (
    <>
      <path d="M62 32c-4-14 0-24 8-30 6 8 4 20-2 30 8-10 18-14 28-10-4 10-16 16-28 16z" fill="#5d9a45" />
      <path d="M50 32c10-8 26 4 20 18L16 94c-4 3-9-1-7-6z" fill="#ec7a22" />
      <path d="M50 32c6-5 14-2 18 4L9 88z" fill="#f99a48" />
      {line("M44 46l10 8M32 62l8 7M54 38l6 5", "#c95f12", 3.5)}
    </>
  ),
  cheese: (
    <>
      <path d="M6 52 70 18c14 4 22 16 24 34z" fill="#fff0b3" />
      <path d="M6 52h88v32H6z" fill="#eaaa25" />
      <g fill="#c98611"><circle cx="28" cy="68" r="7" /><circle cx="54" cy="75" r="5" /><circle cx="76" cy="65" r="8" /></g>
      <ellipse cx="62" cy="40" rx="8" ry="4.5" fill="#f0cb5c" />
    </>
  ),
  cherry: (
    <>
      {line("M30 62C32 36 46 18 66 8c2 20 6 34 8 48", "#6b8f3a", 4.5)}
      <path d="M64 8c10-8 24-6 32 4-10 10-24 8-32-4z" fill="#5d9a45" />
      <circle cx="28" cy="72" r="22" fill="#b3203c" /><circle cx="74" cy="70" r="22" fill="#8e1530" />
      {line("M17 67c1-5 5-8 9-9", "#f0859a")}
      {line("M63 65c1-5 5-8 9-9", "#d95d78")}
    </>
  ),
  chicken: (
    <>
      <path d="m62 58 20 20c6-3 13 1 12 7-1 4-4 5-7 5 0 4-2 7-6 7-6 1-9-6-6-11L56 66z" fill="#fff6e8" />
      <path d="M8 34C8 14 26 4 44 8c22 5 32 26 26 46-3 10-14 16-24 14C24 66 8 54 8 34z" fill="#b8692a" />
      <path d="M8 34C8 14 26 4 44 8c14 3 24 12 27 25C52 22 26 30 22 56 13 51 8 44 8 34z" fill="#d98b42" />
      {line("M22 30c2-7 8-11 15-12", "#f3bd82", 5)}
    </>
  ),
  corn: (
    <>
      <path d="M50 4c18 0 24 28 22 50S60 92 50 92 30 76 28 54 32 4 50 4z" fill="#f6c02e" />
      <g fill="#dd9a10">
        {[16, 28, 40, 52, 64].flatMap((y) => [38, 50, 62].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" />))}
      </g>
      <path d="M50 98C24 94 12 70 16 40c18 8 32 28 34 58z" fill="#6fa64d" />
      <path d="M50 98c26-4 38-28 34-58-18 8-32 28-34 58z" fill="#4f8a3a" />
    </>
  ),
  egg: (
    <>
      <path d="M50 8c22-2 42 14 42 34 0 14-8 18-12 30-5 15-20 22-36 18C24 86 6 72 8 50 10 28 28 10 50 8z" fill="#fffdf6" />
      <circle cx="50" cy="48" r="20" fill="#f29f1f" />
      {line("M38 44c2-6 7-9 13-9", "#ffd489")}
    </>
  ),
  eggplant: (
    <>
      <path d="M64 26c18 8 22 32 8 50S30 100 16 86s0-32 18-40 16-26 30-20z" fill="#4b2a6b" />
      <path d="M64 26c-14-6-12 12-30 20S2 72 16 86c-2-20 10-28 26-34s18-18 22-26z" fill="#6d4493" />
      <path d="M52 30c2-12 12-16 20-14l8-12 8 6-8 12c4 8 2 18-6 24-2-10-12-14-22-16z" fill="#5d9a45" />
    </>
  ),
  fish: (
    <>
      <path d="m70 50 26-24v48z" fill="#e2764f" />
      <path d="M4 50c14-26 48-34 76 0-28 34-62 26-76 0z" fill="#f2936d" />
      {line("M30 31c8 12 8 26 0 38", "#c95c38", 3.5)}
      {line("M44 38c5 8 5 16 0 24M56 40c4 7 4 13 0 20", "#ffd2be", 3.5)}
      <circle cx="20" cy="45" r="3.5" fill="#3a1c12" />
    </>
  ),
  leaf: (
    <>
      <path d="M50 96C10 76 12 30 50 4c38 26 40 72 0 92z" fill="#9bd07c" />
      <path d="M50 96C40 70 40 34 50 4c38 26 40 72 0 92z" fill="#79b95f" />
      {line("M50 98V26M50 74 30 58M50 74l20-16M50 54 34 40M50 54l16-14", "#eaf8df", 3.5)}
    </>
  ),
  lentil: (
    <>
      {([[24, 40], [46, 30], [70, 38], [34, 52], [58, 48], [80, 52], [18, 54]] as const).map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="13" ry="9" fill={i % 2 ? "#e8a052" : "#c97a34"} />
      ))}
      <path d="M4 54h92c0 24-18 40-46 40S4 78 4 54z" fill="#fff6ea" />
      <path d="M10 68h80c-2 4-3 6-5 8H15c-2-2-4-5-5-8z" fill="#8c4526" />
    </>
  ),
  meat: (
    <>
      <path d="M20 22C38 4 74 8 88 30s4 52-22 60-54-2-58-26 0-30 12-42z" fill="#f6dfd3" />
      <path d="M28 28c14-12 42-10 52 8s2 40-18 46-42-2-46-20 2-24 12-34z" fill="#b8433f" />
      <path d="M28 28c14-12 42-10 52 8C60 28 36 36 28 74 8 62 14 40 28 28z" fill="#d0615a" />
      {line("M40 58c8-10 18-12 26-8M46 72c6-6 12-8 18-6", "#f3c4b8")}
      <circle cx="38" cy="38" r="8" fill="#f6dfd3" />
    </>
  ),
  mushroom: (
    <>
      <path d="M38 50h24l5 36c0 8-34 8-34 0z" fill="#fbf3e6" />
      <path d="M38 50h24l1.5 10h-27z" fill="#dcc6a8" />
      <path d="M6 52C6 24 26 10 50 10s44 14 44 42c0 6-88 6-88 0z" fill="#8a5a3a" />
      <g fill="#b98560"><ellipse cx="34" cy="30" rx="8" ry="5" /><ellipse cx="60" cy="24" rx="6" ry="4" /><ellipse cx="72" cy="40" rx="7" ry="4" /></g>
    </>
  ),
  onion: (
    <>
      {line("M44 18 38 4M50 18V2M56 18l7-13", "#7ba550", 5)}
      <path d="M50 14c4 14 38 18 38 46 0 20-16 34-38 34S12 80 12 60c0-28 34-32 38-46z" fill="#b8763a" />
      <path d="M50 14c-4 14-38 18-38 46 0 20 16 34 38 34-24-18-22-50 0-80z" fill="#d59a55" />
      {line("M50 22c14 20 14 48 2 68", "#8f5722", 3)}
    </>
  ),
  pasta: (
    <>
      <path d="M12 52c0-22 16-34 38-34s38 12 38 34z" fill="#f3c54f" />
      {line("M20 50c0-14 8-24 20-26M32 50c0-12 8-18 18-18s18 6 18 18M44 50c0-5 2-8 6-8s6 3 6 8M80 50c0-14-8-24-20-26", "#d4961f")}
      <path d="M34 24c4-6 14-4 16 0-2 6-12 6-16 0z" fill="#5d9a45" />
      <path d={BOWL} fill="#fffaf0" />
      <path d="M12 68h76c-2 4-3 5-5 8H17c-2-3-3-4-5-8z" fill="#3f78a8" />
    </>
  ),
  pepper: (
    <>
      <path d="M48 24c-2-10 0-16 6-22l8 5c-4 5-5 9-4 17z" fill="#4f8a3a" />
      <path d="M50 26c12-10 42-6 38 24-2 24-14 46-26 46-6 0-8-4-12-4s-6 4-12 4C26 96 14 74 12 50 8 20 38 16 50 26z" fill="#c92a22" />
      <path d="M50 26c-12-10-42-6-38 24 2 24 14 46 26 46-8-20-8-54 12-70z" fill="#e64e3c" />
      {line("M24 44c0-6 3-10 8-11", "#f99a86", 5)}
    </>
  ),
  pizza: (
    <>
      <path d="M6 22c26-16 62-16 88 0l-6 12H12z" fill="#b8702c" />
      <path d="M12 32c24-12 52-12 76 0L52 95c-1 2-3 2-4 0z" fill="#f8cd5e" />
      <g fill="#cc3b2c"><circle cx="36" cy="42" r="8" /><circle cx="62" cy="40" r="7" /><circle cx="50" cy="64" r="8" /></g>
      <path d="M46 48c3-6 9-6 12-4-1 6-8 8-12 4zM28 54c2-3 6-3 9-1-2 4-7 4-9 1z" fill="#4f8a3a" />
    </>
  ),
  plate: (
    <>
      <circle cx="50" cy="50" r="44" fill="#fff" />
      <circle cx="50" cy="50" r="30" fill="#e3e9e4" />
      {line("M36 44c3-7 8-11 15-12", "#fff")}
    </>
  ),
  plum: (
    <>
      <path d="M54 16c26 0 38 20 36 42S70 96 48 96 10 80 10 58s18-42 44-42z" fill="#4a3277" />
      <path d="M54 16C28 16 10 36 10 58s16 38 38 38c-16-20-16-58 6-80z" fill="#6d51a3" />
      {line("M24 52c2-7 7-12 13-14", "#ab95d6", 5)}
      {line("M54 18c0-6 2-10 5-14", "#5b3a1e", 5)}
      <path d="M58 12c8-10 20-10 28-4-4 10-18 12-28 4z" fill="#5d9a45" />
    </>
  ),
  porridge: (
    <>
      <ellipse cx="50" cy="48" rx="44" ry="16" fill="#fff3df" />
      <circle cx="34" cy="42" r="8" fill="#b8324f" /><circle cx="50" cy="38" r="8" fill="#d6496a" /><circle cx="64" cy="44" r="8" fill="#b8324f" />
      <path d={BOWL} fill="#a03a58" />
      {line("M16 64c3 8 8 14 15 18", "#c86a85")}
    </>
  ),
  potato: (
    <>
      <ellipse cx="62" cy="38" rx="32" ry="24" fill="#a87a3d" transform="rotate(-14 62 38)" />
      <ellipse cx="38" cy="64" rx="34" ry="25" fill="#c4944f" transform="rotate(12 38 64)" />
      <g fill="#8a612c"><circle cx="26" cy="58" r="2.5" /><circle cx="44" cy="72" r="2.5" /><circle cx="50" cy="56" r="2" /><circle cx="72" cy="32" r="2.5" /></g>
    </>
  ),
  pumpkin: (
    <>
      <path d="M47 26c0-9 4-15 12-18l5 7c-5 2-7 6-7 11z" fill="#3f6b35" />
      <ellipse cx="26" cy="58" rx="22" ry="29" fill="#d9691a" /><ellipse cx="74" cy="58" rx="22" ry="29" fill="#d9691a" />
      <ellipse cx="38" cy="58" rx="20" ry="33" fill="#e87a22" /><ellipse cx="62" cy="58" rx="20" ry="33" fill="#e87a22" />
      <ellipse cx="50" cy="58" rx="14" ry="35" fill="#f58d33" />
    </>
  ),
  rice: (
    <>
      <path d="M12 52c2-20 18-36 38-36s36 16 38 36z" fill="#fffdf7" />
      {line("M30 40l5-3M44 28l6 2M60 34l5-3M40 46l6 1M56 46l5-3M70 44l4 2", "#d8cfb8")}
      <path d={BOWL} fill="#2f6f8f" />
      <path d="M12 68h76c-2 4-3 5-5 8H17c-2-3-3-4-5-8z" fill="#9fd0e0" />
    </>
  ),
  sausage: (
    <>
      {line("M18 58c14 16 46 12 62-18", "#b5553a", 26)}
      {line("M18 54c14 14 42 10 57-16", "#d9775a", 14)}
      {line("M34 58l5-9M50 56l3-10M65 46l-1-9", "#8f3c26")}
      {line("M22 86c8-8 14 6 22-2s14 6 22-2 12 2 16-4", "#eab42a", 6)}
    </>
  ),
  shrimp: (
    <>
      {line("M74 26C40 12 16 34 20 60c2 16 18 26 36 20", "#ee7f5b", 22)}
      {line("M62 14l4 18M42 14l8 18M24 26l14 14M12 48l19 3M16 72l16-9M36 92l4-18", "#fbd0bd")}
      <path d="M52 68c10-4 24 0 28 10-8 2-10 4-12 12-12-2-20-10-16-22z" fill="#d95f3d" />
      {line("M76 22c10-8 16-8 20-6M78 28c8 0 14 2 18 8", "#d95f3d", 3)}
      <circle cx="72" cy="22" r="3" fill="#3a1c12" />
    </>
  ),
  soup: (
    <>
      <ellipse cx="50" cy="50" rx="46" ry="16" fill="#fff6ea" />
      <ellipse cx="50" cy="50" rx="39" ry="11" fill="#e89a3a" />
      <circle cx="38" cy="50" r="5" fill="#ec6a22" /><circle cx="60" cy="47" r="5" fill="#ec6a22" />
      <path d="M46 54c3-4 8-4 11-1-3 4-8 4-11 1z" fill="#4f8a3a" />
      <path d="M4 52c8 14 84 14 92 0 0 26-18 42-46 42S4 78 4 52z" fill="#3b7d6d" />
      {line("M34 26c-5-6 5-10 0-18M52 24c-5-6 5-10 0-18M70 26c-5-6 5-10 0-18", "#fff")}
    </>
  ),
  strawberry: (
    <>
      <path d="M50 24c14-10 42-4 38 22S62 96 50 96 16 72 12 46s24-32 38-22z" fill="#cf2f3f" />
      <path d="M50 24C36 14 8 20 12 46s26 50 38 50C32 76 32 42 50 24z" fill="#ea5560" />
      <g fill="#ffd9a0">
        {([[28, 44], [44, 40], [60, 42], [74, 46], [36, 60], [52, 58], [66, 62], [44, 76], [58, 76]] as const).map(([x, y]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2.3" ry="3.5" />
        ))}
      </g>
      <path d="M50 4l6 14 16-8-6 14 14 6c-10 6-22 2-30-4-8 6-20 10-30 4l14-6-6-14 16 8z" fill="#4f8a3a" />
    </>
  ),
  tomato: (
    <>
      <ellipse cx="50" cy="57" rx="43" ry="38" fill="#b32a1c" />
      <ellipse cx="46" cy="54" rx="37" ry="33" fill="#ec5a42" />
      {line("M20 50c2-8 7-13 14-15", "#fba08c", 5)}
      <path d="m50 24 7 12 17-5-9 13 9 12-17-4-7 13-7-13-17 4 9-12-9-13 17 5z" fill="#3f7f3c" />
      {line("M50 34V12", "#3f7f3c", 6)}
    </>
  ),
  zucchini: (
    <>
      {line("M22 76 72 26", "#3f7a37", 34)}
      {line("M18 68 64 22", "#6aa552", 8)}
      {line("M34 82 80 36", "#2f6330", 5)}
      <path d="m74 10 6-8 18 18-8 6z" fill="#a9c46a" />
      <circle cx="26" cy="74" r="19" fill="#dcebb0" />
      <g fill="#b3cc7a"><ellipse cx="20" cy="70" rx="2.5" ry="4" /><ellipse cx="31" cy="68" rx="2.5" ry="4" /><ellipse cx="26" cy="81" rx="2.5" ry="4" /></g>
    </>
  ),
};

/** Decoration only: the dish's name stands next to it. */
export function MotifArt(props: { motif: Motif }) {
  return (
    <svg className="motif" viewBox="0 0 100 100" aria-hidden>
      {SHAPES[props.motif]}
    </svg>
  );
}

/** The motif on a small square of its tone, for rows and headings. */
export function Swatch(props: { motif: Motif }) {
  return (
    <span className={`swatch tone-${props.motif}`}>
      <MotifArt motif={props.motif} />
    </span>
  );
}
