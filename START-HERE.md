# START-HERE — jalankan demo AgentPay di PC (Windows)

Repo ini jalan di Node.js. Di PC user sudah terinstall Node v26 — cukup ikuti langkah ini.

## 1. Clone + install (satu perintah)

```powershell
git clone https://github.com/rahmatnurli2001/agentpay-hedera.git
cd agentpay-hedera
npm install
```

## 2. Isi `.env`

```powershell
copy .env.example .env
notepad .env
```

Yang harus diisi (semuanya **testnet**, tidak bernilai — kunci dibuat saat build, ada di catatan build):

- `OPERATOR_ID`, `OPERATOR_KEY` — akun agen
- `MERCHANT_ID`, `MERCHANT_KEY` — akun merchant
- `FACILITATOR_ID`, `FACILITATOR_KEY` — akun fee-payer facilitator
- `FACILITATOR_URL` — untuk demo di PC pakai `https://api.testnet.blocky402.com` (tanpa API key)
- `GEMINI_API_KEY` — buat gratis di https://aistudio.google.com/apikey
- `HCS_TOPIC_ID`, `PAY_TOKEN_ID` — hasil `npm run setup`

## 3. Jalankan 3 terminal

Terminal 1 — facilitator (hanya bila `FACILITATOR_URL` localhost; di PC lewati langkah ini):

```powershell
npm run facilitator
```

Terminal 2 — layanan x402:

```powershell
npm start
```

Terminal 3 — agen:

```powershell
npm run agent
```

## 4. Demo

Buka http://localhost:3000 di browser, ketik: **"Berapa harga HBAR sekarang?"**

Agen akan membayar 0,01 HBAR sendiri lewat x402, lalu menjawab dengan harga + tautan HashScan transaksi + entri audit HCS.

Cek cepat tanpa chat: `npm run smoke` (bayar `/quote` end-to-end + verifikasi di mirror node).

## 5. Rekam video demo (≤ 5 menit)

Ikuti shot list di `BUILD-REPORT.md` (bagian "Shot list video demo") — urutan: chat → 402 → bayar → harga + HashScan → jadwalkan pembayaran → token PAY.
