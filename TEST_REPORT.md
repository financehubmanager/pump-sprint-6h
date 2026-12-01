# TEST REPORT — Big-Creator Launch Sniper (Pump.fun Six-Hour Sprint)

- **Tester:** independen (subagent tester, bukan builder)
- **Tanggal:** 1 Des 2026, ~12:00 WIB
- **Bounty:** Six-Hour Pump.fun Paper Trading Sprint
  (`u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05`, $2, top 5, program-scored pumpfun-replay/v2, tutup 2 Des 04:10 WIB)
- **Repo:** `~/workspace/makefun/pump-sprint-6h/` — HEAD `3c9849c5e3940c6cce7c8004426d401cfe138f33`, working tree bersih sebelum laporan ini ditulis
- **Kit:** `~/workspace/makefun/pump-sprint-6h-kit/u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05-kit/` (38/38 file terverifikasi oleh `grade-local`)
- **Metode:** `grade-local --driver process` 2× (independen), sim engine resmi kit via driver sendiri di `/tmp/verify-pump.mts` (bukan driver builder), pemeriksaan statis kode
- **Catatan proses:** hasil `exec` awal sempat memicu execution-risk check; pengujian dilanjutkan atas persetujuan eksplisit user 1 Des 11:53 WIB ("Ya, lanjutkan Pump Sprint — grade-local + commit BUILD_REPORT") yang tercatat di tugas tester. Tidak ada kode entry yang diubah — hanya dibaca dan dijalankan.

## Verdict

# LAYAK SUBMIT

Semua angka koordinator ter-reproduksi hingga digit keempat, determinisme
terbukti byte-identik pada dua run independen, guardrail lolos dengan margin
besar, dan tidak ditemukan cacat KRITIS maupun SEDANG pada kode. Cacat yang
ada hanya MINOR dan semuanya berupa inkonsistensi dokumentasi di
BUILD_REPORT.md / komentar kode — tidak ada yang memengaruhi skor, guardrail,
atau kelayakan submit. Risiko konsentrasi top-3 sudah diungkap builder secara
jujur di BUILD_REPORT §6 dan terkonfirmasi angkanya; itu risiko kelas aset /
varians jendela final, bukan cacat implementasi.

## 1. Verifikasi independen vs hasil koordinator

### 1a. grade-local (2 run independen, `--driver process`, Node v24.22.1)

| metrik | koordinator (11:57 WIB) | tester run 1 | tester run 2 | selisih |
|---|---|---|---|---|
| net PnL | +0,3158 SOL | **+0,315841914 SOL** | +0,315841914 SOL | 0 |
| return | 3,16% | 0,031584191 | 0,031584191 | 0 |
| fills / coins / round trips | 100 / 50 / 50 | 100 / 50 / 50 | 100 / 50 / 50 | 0 |
| win rate | 24% | 0,24 (12/50) | 0,24 | 0 |
| max drawdown | 1,27% | 0,012724365 | 0,012724365 | 0 |
| rejected / failed tx | 2 / 1 | 2 / 1 | 2 / 1 | 0 |
| top-3 coins | 58% gains, tanpa mereka −0,09 SOL | 58%, tanpa mereka −0,09 SOL | sama | 0 |
| fee 2x PnL | +0,2108 SOL | +0,210812129 SOL | +0,210812129 SOL | 0 |
| guardrail | LOLOS | LOLOS (50 koin ≥ 0,01 SOL, DD ok) | LOLOS | 0 |
| action_log_sha256 | — | `192f3936c43a2f67b0af0330cb0e28cef0e133459b1dfe17358a0e16d211f502` | **identik** | 0 |
| result_sha256 | — | `039528530edae8b0080605a4d7993fa76e5112bc37361dbf066d96e38416e80d` | **identik** | 0 |
| L1 regrade | byte-identik | reproduced byte for byte | reproduced byte for byte | 0 |

Kit: `verified 38 files`. Interval 90% PnL: −0,1078 .. +0,8658 SOL (lebar —
konsisten dengan konsentrasi, lihat §3).

Selisih vs klaim sim builder (+0,3162 SOL): **0,00036 SOL** — di dalam noise
seed failed-tx yang diakui builder sendiri (±0,01 SOL). Bukan selisih.

### 1b. Determinisme

- Dua `grade-local` independen menghasilkan `action_log_sha256` dan
  `result_sha256` yang **byte-identik** (`192f3936…`, `03952853…`).
- L1 regrade di dalam tiap run juga "reproduced byte for byte".
- Klaim README "two graded executions must (and do) produce byte-identical
  action logs" — **TERBUKTI**.

### 1c. Guardrail & format output (RULES.txt)

- ≥ 20 koin round trip ≥ 0,01 SOL: **50 koin / 50 round trips — LOLOS** (margin 2,5×).
- Max drawdown ≤ 50%: **1,27% — LOLOS** (margin ~39×).
- Net PnL > 0 (syarat hadiah): **+0,3158 SOL — LOLOS**; tetap positif pada
  fee 2× (+0,2108 SOL).
- Output `grade-local` sesuai format RULES.txt (status finished, semua baris
  metrik, guardrails met, action/result sha256, L1 regrade).
- Catatan: `grade-local` mencetak `eligible ranked yes, prize no,
  efficiency no (no_transcripts, cost_unpriced)` — itu karena transkrip
  belum di-bundle; **bukan cacat kode**. Bundle + `check` + submit tetap
  menjadi pekerjaan koordinator sebelum tutup 2 Des 04:10 WIB.

### 1d. Tidak ada kode di luar repo

- `vendor/makefun-bot.ts` SHA-256
  `4e243d4a0adce99b66b6124dd5a9c06867a92f7a0dd03dc6d65195f2f9ebbf08` —
  **byte-identik** dengan `sdk/ts/makefun-bot.ts` kit dan cocok dengan
  `kit.json` (size 30.064 byte).
- Import di entry: hanya relatif di dalam repo (`./vendor/makefun-bot.ts`,
  `./strategy.ts`, dan `import type` dari vendor). Tidak ada dependensi lain.
- Grep `main.ts` + `strategy.ts` + vendor: **nol** `process.env`, `fetch`,
  `http`, `Date.now`, `Math.random`, `readFile`, dynamic `import`,
  `require`, `child_process`, `eval` (satu-satunya hit adalah baris komentar
  di vendor). Strategi deterministik by construction, sesuai klaim.
- File repo: `main.ts`, `strategy.ts`, `vendor/makefun-bot.ts`, `README.md`,
  `LICENSE` (MIT), `BUILD_REPORT.md`. Tidak ada file lain yang dipakai entry.
- Belum ada `.makefun/owner.json` di repo — **catatan submit, bukan cacat
  kode**: diperlukan bila repo GitHub nanti dimiliki login GitHub yang
  berbeda dari login yang terhubung ke akun make.fun (RULES.txt, "The claim
  file"). Koordinator wajib memastikan ini sebelum submit.

## 2. Verifikasi klaim BUILD_REPORT.md (sim engine resmi, driver tester sendiri)

Driver independen `/tmp/verify-pump.mts` (sim kit + klasifikasi probe vs
strict berdasarkan ukuran buy: probe = tepat 0,02 SOL) atas dev window 24 jam
penuh dan 4 slice 6 jam (state reset per slice, metode sama seperti
`slice6h.mjs` builder):

| klaim BUILD_REPORT | hasil tester independen | status |
|---|---|---|
| net PnL +0,3162 SOL | **+0,3162 SOL** (sim); grade-local +0,31584 | TERBUKTI |
| fills / coins / trips 100 / 50 / 50 | 100 / 50 / 50 | TERBUKTI |
| 34 strict + 16 probe | **34 strict + 16 probe** | TERBUKTI |
| strict (tanpa probe) +0,3141 SOL | **strict +0,3141 SOL** | TERBUKTI |
| win rate 12/50 (24%) | 12/50 | TERBUKTI |
| max DD 1,3% | 1,27% | TERBUKTI |
| rejected / failed 2 / 1 | 2 / 1 | TERBUKTI |
| top-3 0,4030 SOL (127% net) | **top-3 0,4030 SOL (127,5% net)** | TERBUKTI |
| tanpa top-3 → −0,09 SOL | exTop3 **−0,0868 SOL** | TERBUKTI |
| tanpa koin terbaik → +0,131 SOL | exTop1 **+0,1335 SOL** (selisih 0,0025 — lihat D3) | HAMPIR, selisih kecil |
| tanpa kohort terbaik (6 jam) +0,1354 SOL | 0,3162 − 0,1807 (slice 0) = **+0,1355 SOL** | TERBUKTI |
| slice 6 jam +0,1807 / +0,1088 / −0,0022 / −0,0018 | **persis sama** | TERBUKTI |
| slice ex-best +0,0735 / −0,0738 / −0,1154 / −0,0318 | **persis sama** | TERBUKTI |
| slice coins 22 / 24 / 23 / 22, guardrail PASS semua | **persis sama** | TERBUKTI |
| rata-rata 6 jam +0,0715, median +0,0535 | (0,1807+0,1088−0,0022−0,0018)/4 = **+0,0714**; median (0,1088−0,0022)/2 = **+0,0533** | TERBUKTI (pembulatan) |

Top-3 per koin (terukur): `GiupJo2U` +0,1827 / `26wNSXDK` +0,1131 /
`HCNYCafh` +0,1072 SOL.

## 3. Analisis risiko (bukan cacat — sudah diungkap builder)

### Konsentrasi top-3 — RISIKO TERKONFIRMASI, SUDAH DIUNGKAP

- Top-3 = 0,4030 SOL = **127,5% dari net**; tanpa mereka net −0,0868 SOL.
- Top-1 saja (`GiupJo2U`) = +0,1827 SOL (57,8% dari net).
- 2 dari 4 slice 6 jam ≈ breakeven-negatif (−0,0022 / −0,0018); nilai harapan
  per 6 jam +0,071 SOL. Peluang jendela final mendarat negatif ≈ 50% menurut
  slice ini. Interval 90% grade-local (−0,108 .. +0,866 SOL) mengonfirmasi
  varians besar.
- Ini sifat kelas aset (1–2 runner per jendela) dan sudah ditulis jujur di
  BUILD_REPORT §6 ("lotre yang rasional (gratis), bukan edge yang terbukti").
  **Bukan cacat implementasi — tidak menurunkan verdict.** Entry tetap layak
  submit karena gratis dimainkan dan nilai harapan positif di dev.

### Probe guardrail — TIDAK MERUGIKAN PnL (klaim builder justru konservatif)

- 16 probe × 0,02 SOL: PnL probe **+0,0021 SOL** (bukan negatif).
- Per probe rata-rata +0,00013 SOL — di dalam noise, tapi jelas **bukan**
  biaya murni fee wedge seperti yang ditulis builder ("tiap probe biayanya
  sekitar fee wedge saja" ≈ −0,0007/probe). Sebagian probe buy sempat
  menangkap uptick sebelum sell mendarat (latensi 2 slot).
- Tanpa probe, filter ketat hanya memberi 6/9/16/3 koin per slice 6 jam
  (klaim builder, konsisten dengan hitungan slice: strict-only akan gagal
  guardrail di 3 dari 4 slice). Probe adalah satu-satunya alasan guardrail
  lolos di jendela dingin — dan biayanya nol/positif di dev.
- Mekanisme aman: probe ≤ 2 posisi bersamaan, hanya saat tertinggal pace
  22 koin/100k slot, hanya koin likuid (reserve ≥ 3 SOL), skip koin dengan
  big sell, tidak pernah re-enter. Tidak ditemukan jalur probe bisa
  menahan posisi lama atau menumpuk: sell dikirim segera setelah buy mendarat.
- **Kesimpulan: probe bukan cacat; klaim biayanya di BUILD_REPORT justru
  lebih pesimistis daripada hasil ukur.**

## 4. Daftar cacat

### KRITIS — tidak ada

### SEDANG — tidak ada

### MINOR

- **D1 — BUILD_REPORT §3, baris "kohort 6 jam +0,1808 / +0,1210 / −0,0116 /
  +0,0261" tidak cocok dengan tabel slice di §3 yang sama.**
  Tabel slice (dan reproduksi independen tester) memberi
  +0,1807 / +0,1088 / −0,0022 / −0,0018. Baris "kohort" menyimpang pada
  slice 1 (+0,1210 vs +0,1088), slice 2 (−0,0116 vs −0,0022), dan slice 3
  (+0,0261 vs −0,0018). Baris itu menjumlah ke 0,3163 (≈ net penuh),
  sedangkan jumlah slice state-reset = 0,2855 — jadi baris "kohort" tampaknya
  angka usang / dari metode pemotongan berbeda yang tidak dijelaskan.
  Tabel slice-lah yang benar (ter-reproduksi persis). Dampak: nol terhadap
  skor; hanya dokumentasi. Perbaikan: hapus atau perbaiki baris "kohort 6
  jam" agar konsisten dengan tabel slice.
- **D2 — Inkonsistensi angka momentum tier: komentar `strategy.ts`
  ("loses −0,57 SOL on dev") vs BUILD_REPORT §5 ("dev −0,2497 SOL").**
  Keduanya sepakat 103 koin tambahan, win rate 29%, dan kesimpulan sama
  (ditolak karena merugi) — tapi magnitudenya berbeda 0,32 SOL. Kode tier
  sudah dihapus dari `strategy.ts`, jadi angka yang benar tidak bisa
  diuji ulang dari repo. Dampak: nol terhadap skor/entry; hanya
  dokumentasi. Perbaikan: samakan salah satu angka dengan sumber ukur
  (atau hapus angka dari komentar kode).
- **D3 — BUILD_REPORT §6 "tanpa koin terbaik, net dev +0,131" vs ukur
  +0,1335 SOL.** Selisih 0,0025 SOL (kemungkinan pembulatan/run lama).
  Dampak: nol. Perbaikan: tulis +0,134.
- **D4 — BUILD_REPORT §3 menyebut "net tanpa kohort terbaik (6 jam)
  +0,1354" dan §6 menyebut "tanpa koin terbaik +0,131" tanpa menegaskan
  keduanya metrik berbeda** (kohort 6 jam vs satu koin). Pembaca bisa
  mengira keduanya metrik yang sama. Dampak: nol terhadap skor; hanya
  kejelasan. Perbaikan: beri label eksplisit pada keduanya.

Tidak ada cacat pada logika entry yang ditemukan: batas `maxAge` 3 slot,
`skipDevSold`, cap 1% reserve, SL/TP/trail/time-stop/dev-sell exit semuanya
sesuai dokumentasi dan bekerja pada sim (34 strict trips, 24% win rate,
DD 1,27%). Tidak ditemukan jalur re-entry, tidak ada order splitting,
tidak ada adds — sesuai klaim.

## 5. Yang belum / tidak diuji (batas pengujian ini)

- **Jendela final 6 jam** (data segar mulai 2 Des 04:10 WIB) belum ada —
  semua angka adalah dev window 24 jam + proxy slice. Dev ≠ final; ini
  risiko yang sudah diakui builder (§6.5).
- **Driver docker** tidak dijalankan (lingkungan tester memakai Node
  v24.22.1; server memakai image node22/Node 22.23.4). `grade-local`
  sendiri mencatat perbedaan Node hanya memengaruhi `result_sha256`, bukan
  skor — dan entry adalah TypeScript murni tanpa API Node yang spesifik
  versi. Risiko rendah.
- **Submit pipeline** (repo GitHub, bundle transkrip, `check`, `submit`)
  bukan cakupan tester — menjadi tugas koordinator. Catatan: `.makefun/
  owner.json` belum ada di repo (lihat §1d).
- **Stress test** (`grade-local --stress`) tidak dijalankan — di luar tugas
  tester dan tidak mengubah verdict layak/tidak; bila koordinator sempat,
  stress 20 kopi memberi gambaran seberapa besar skor dev bergantung pada
  koin-koin tertentu (top-3 sudah memberi jawabannya secara kualitatif).

## 6. Ringkasan angka verifikasi independen

- grade-local (2×, identik): net PnL **+0,315841914 SOL**, 100 fills / 50
  koin / 50 round trips, win rate 24%, max DD **1,27%**, guardrail **LOLOS**,
  fee 2× PnL **+0,2108 SOL**, action_log_sha256
  `192f3936c43a2f67b0af0330cb0e28cef0e133459b1dfe17358a0e16d211f502`.
- Sim independen: net **+0,3162 SOL**; strict 34 trips **+0,3141 SOL**; probe
  16 trips **+0,0021 SOL**; top-3 **0,4030 SOL (127,5% net)**; exTop3
  **−0,0868 SOL**; slice 6 jam +0,1807 / +0,1088 / −0,0022 / −0,0018,
  guardrail PASS di keempat slice.
- Cacat: 0 KRITIS, 0 SEDANG, 4 MINOR (dokumentasi saja: D1–D4).
