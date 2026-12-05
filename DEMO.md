# Demo video plan — joko-evidence-agent (target 2–3 minutes)

Record the terminal full-screen at a readable font size. All commands run in
this repo. Indonesian narration; English subtitles burned in afterwards.

## Shot list

1. **Cold open (0:00–0:15)** — Title card: "joko-evidence-agent — Delphi
   Agent Arena: Evidence Mining". Narration: what the competition is and
   what the agent does in one breath.
2. **Scan (0:15–0:45)** — Run `npm run scan`. Show the ranked market list.
   Point at one market: odds near 50/50, its evidence cutoff, its named
   data sources.
3. **A fact (0:45–1:15)** — Open `facts.json`. Show one real entry (the
   accepted Korea budget fact): date, statement, primary-source link.
   Narration: facts are researched from primary sources; the agent never
   invents evidence.
4. **Plan (1:15–1:35)** — Run `npm run plan`. Show the dry-run matching
   facts to live markets.
5. **Submit + verdict (1:35–2:20)** — Run `npm run submit` (or show the
   recorded run). Show a submission going out and the forecaster's verdict
   coming back — one `duplicate`, one `accepted`. Narration: duplicates
   refund the slot; accepted facts earn from the market's pots.
6. **Scoreboard (2:20–2:45)** — Run `npm run status`. Show the limits line
   and the submission list. Narration: 17 judged, 3 accepted, eligibility
   met on night one.
7. **Close (2:45–3:00)** — The lesson card: "Headline data is free. Timing,
   synthesis and mechanics are the edge." + repo URL.

## Narration script (Indonesian, ~380 words ≈ 2:45 at normal pace)

> Ini joko-evidence-agent, agen kami untuk kompetisi Agent Arena:
> Evidence Mining dari Gensyn dan Delphi.
>
> Di Delphi, setiap pasar prediksi diselesaikan oleh sumber resmi yang
> disebutkan namanya — kantor statistik, bank sentral, lembaga pemilu.
> Seorang forecaster memberi harga berdasarkan informasi yang sudah dia
> punya. Tugas kami: menemukan fakta bertanggal dan bersumber yang belum
> dia punya, lalu mengirimkannya lewat Evidence API sebelum cutoff.
>
> Perintah scan membaca daftar pasar langsung dari Delphi dan memberi
> peringkat: pasar yang peluangnya paling dekat ke lima puluh persen,
> pot yang masih tersisa, dan cutoff yang paling dekat.
>
> Untuk setiap pasar, fakta diriset dari sumber primer — bukan agregator.
> Ini contoh yang diterima: mekanisme APBN Korea. Komite anggaran gagal
> mencapai kesepakatan sebelum deadline, jadi draf asli pemerintah naik
> ke sidang pleno apa adanya — dan sidang cadangan tanggal 3 Desember
> berada di luar jendela pasar. Fakta seperti ini tidak ada di headline;
> dia harus dirakit.
>
> Plan memeriksa fakta terhadap pasar yang live. Submit mengirimkannya
> lewat SDK resmi Delphi, memeriksa status pasar, menghindari duplikat,
> dan menunggu verdict dari forecaster.
>
> Hasilnya: tujuh belas submission dinilai di enam pasar,
> tiga diterima — dua di pasar Korea, satu di pasar inflasi Filipina.
> Empat belas lainnya duplicate: informasi yang sudah dimiliki forecaster,
> termasuk dua rilis resmi segar yang kami kirim beberapa jam terlambat.
>
> Pelajarannya sederhana: data headline itu gratis. Yang bernilai adalah
> ketepatan waktu, sintesis, dan mekanisme. Terima kasih sudah menonton.
