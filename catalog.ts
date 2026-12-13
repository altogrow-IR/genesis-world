export const goods =
  "小麦 木材 石材 鉄鉱石 銅鉱石 石炭 金 野菜 肉 魚 水 布 皮革 鉄 工具 医薬品 電力 羊毛 紙 書物 機械 ガラス 回路".split(
    " ",
  );
export const ages =
  "原始時代 農耕時代 古代文明 中世 産業革命 近代文明 現代文明 未来文明".split(
    " ",
  );
export const tech =
  "採集 火の利用 石器 土器 定住 栽培 灌漑 畜産 織物 車輪 文字 青銅器 製紙 数学 建築 製鉄 風車 印刷 航海 薬学 蒸気機関 機械化 鉄道 発電 化学 衛生学 通信 工業化 航空 抗生物質 電子工学 情報科学 太陽光 自動化 遺伝学 核融合 量子計算 人工知能 宇宙開発 恒星航行".split(
    " ",
  );
export const powers =
  "住民の誕生 動物の生成 森林の生成 山の生成 河川の生成 降雨 豊穣 治療 資源の追加 祝福 隕石 雷 地震 洪水 山火事 火山噴火".split(
    " ",
  );
export const names =
  "住宅 農場 井戸 倉庫 集会所 牧場 市場 木材加工所 採石場 漁港 学校 織物工房 銅鉱山 製紙所 役所 鉱山 炭鉱 製鉄所 工具工房 風車 病院 薬局 図書館 城 金山 発電所 工場 ガラス工房 大学 研究所 半導体工場 融合炉".split(
    " ",
  );
const output = [
  -1, 7, 10, -1, -1, 8, -1, 1, 2, 9, 19, 11, 4, 18, -1, 3, 5, 13, 14, 0, -1, 15,
  19, -1, 6, 16, 20, 21, 19, 19, 22, 16,
];
export const plans = names.map((name, i) => ({
  name,
  wood: 6 + i,
  stone: 2 + Math.floor(i * 0.7),
  time: 3 + Math.floor(i / 3),
  jobs: 1 + (i % 4),
  cost: 4 + i,
  upkeep: 0.001 * (i + 1),
  out: output[i],
  input:
    (
      {
        11: [17],
        13: [1],
        17: [3, 5],
        18: [13],
        19: [10],
        21: [7, 10],
        22: [18],
        25: [5],
        26: [13, 16],
        27: [2],
        30: [4, 16, 21],
      } as Record<number, number[]>
    )[i] || [],
  need: i < 5 ? 0 : i - 1,
}));
export const clamp = (x: number, max = 1) => Math.max(0, Math.min(x, max));
export function rand(r: { rng: number }) {
  r.rng = (Math.imul(r.rng, 1664525) + 1013904223) >>> 0;
  return r.rng / 4294967296;
}
export const N = 96,
  idx = (x: number, z: number) => Math.round(x) + 48 + (Math.round(z) + 48) * N,
  xx = (i: number) => (i % N) - 48,
  zz = (i: number) => Math.floor(i / N) - 48;
