# DAMARA MOBILE TRACKER

Aplikasi web mobile-first untuk mencatat **absensi teknisi** dan **aktivitas kerja lapangan** PT Damara Rekayasa Solusi. Proyek ini dibuat untuk UTS Mobile Programming dengan arsitektur **MVVM**, state reaktif berbasis **Proxy + CustomEvent**, dan penyimpanan **LocalStorage** — tanpa framework, tanpa library eksternal.

- **Platform:** mobile-first web (responsif hingga desktop)
- **Bahasa UI:** English
- **Tema:** Light & Dark
- **Teknologi:** HTML5, CSS3, Vanilla JavaScript ES2022+ (ES Modules)
- **Arsitektur:** Model–View–ViewModel
- **Penyimpanan:** LocalStorage

---

## 1. Cara menjalankan

ES Modules membutuhkan HTTP, bukan `file://`. Pilih salah satu:

**Opsi A — VS Code Live Server**
1. Buka folder `damara-mobile-tracker` di VS Code.
2. Klik kanan `index.html` → **Open with Live Server**.
3. Buka `http://127.0.0.1:5500`.

**Opsi B — Python**
```bash
cd damara-mobile-tracker
python -m http.server 8080
```
Buka `http://localhost:8080`.

**Opsi C — Node.js**
```bash
cd damara-mobile-tracker
npx serve .
```

> Jangan membuka `index.html` lewat double-click (`file://`), karena browser memblokir import ES Module dan aplikasi tidak akan berjalan.

### Akun demo
- **Technician name:** bebas, minimal 3 karakter (contoh: `Dimas Pratama`)
- **Password:** `damara123`

Login ini hanya simulasi client-side. Tidak ada server, tidak ada hash password, dan tidak boleh dipakai untuk produksi.

---

## 2. Struktur proyek

```
damara-mobile-tracker/
├── index.html
├── css/
│   ├── style.css          # komponen inti, mobile-first
│   ├── responsive.css     # tablet, desktop, breakpoint wajib 480px
│   └── themes.css         # design token light/dark
├── js/
│   ├── app.js             # composition root: routing, theme, wiring
│   ├── model/
│   │   ├── WorkLogModel.js
│   │   ├── AttendanceModel.js
│   │   └── StorageModel.js
│   ├── viewmodel/
│   │   └── AppViewModel.js
│   ├── view/
│   │   ├── DashboardView.js
│   │   ├── AttendanceView.js
│   │   ├── WorkLogView.js
│   │   ├── HistoryView.js
│   │   ├── SettingsView.js
│   │   ├── LoginView.js      # tambahan: layar login juga sebuah View
│   │   └── components.js     # tambahan: fragmen UI yang dipakai ulang
│   └── utils/
│       ├── notifications.js
│       ├── validators.js
│       ├── dom.js            # tambahan: helper DOM aman (textContent)
│       └── modal.js          # tambahan: dialog konfirmasi berbasis Promise
└── README.md
```

Empat file tambahan di atas hanya berisi helper presentasi. Pemisahan Model / ViewModel / View tetap utuh dan tidak ada dependensi eksternal.

---

## 3. Fitur

| Modul | Fitur |
|---|---|
| Autentikasi | Login nama + password demo, sesi tersimpan, logout, proteksi dashboard |
| Dashboard | Salam dinamis, jam realtime, status absensi hari ini, 4 kartu statistik dari data nyata, feed aktivitas terbaru, ringkasan status hari ini |
| Attendance | Form nama + status (Present/Permission/Sick), validasi, anti-duplikat per teknisi per hari, status hari ini, daftar absensi terbaru |
| Work Logs | Form nama + status + deskripsi (maks. 280), counter karakter, live feed reaktif tanpa reload |
| History | Tab Work Logs / Attendance, pencarian nama, filter status, filter tanggal, urutan terbaru, empty state, hapus dengan konfirmasi |
| Settings | Tema light/dark, default status, export JSON, restore demo, hapus koleksi, info sesi, status storage |
| Lainnya | Toast success/warning/error, multi-tab sync, theme anti-flash, keyboard navigation, focus states |

Data contoh (5 work log, 5 absensi) dimuat otomatis saat pertama kali dibuka agar dashboard dan filter langsung dapat diuji. Tombol **Restore demo** tersedia di Settings.

---

## 4. Arsitektur MVVM

### Model — `js/model/`

| File | Tanggung jawab |
|---|---|
| `WorkLogModel.js` | Entity `{ id, technicianName, status, jobDesc, timestamp }`, factory `create()`, rehidrasi defensif `fromJSON()`, `toJSON()` |
| `AttendanceModel.js` | Entity `{ id, technicianName, status, date, timestamp }`, normalisasi nama, `findDuplicateAttendance()` |
| `StorageModel.js` | Satu-satunya akses LocalStorage: `read`, `write`, `remove`, `subscribe` (lintas tab), serialisasi JSON, deteksi quota, karantina data rusak |

Model **tidak pernah menyentuh DOM** dan tidak tahu apa pun tentang tampilan.

### ViewModel — `js/viewmodel/AppViewModel.js`

Satu sumber kebenaran untuk:

- sesi teknisi aktif,
- koleksi work log dan attendance,
- tema dan preferensi,
- filter pencarian,
- status kesehatan storage.

Semua aksi bisnis ada di sini: `login`, `logout`, `submitAttendance`, `submitWorkLog`, `setTheme`, `setDefaultStatus`, `setFilters`, `clearWorkLogs`, `clearAttendance`, `resetDemoData`, `exportData`.

ViewModel **tidak merender HTML**. Ia hanya mengubah state dan memancarkan event. Umpan balik pengguna dikirim sebagai event `notify`, yang diteruskan oleh `app.js` ke toast.

Statistik dashboard dihitung dari data tersimpan melalui getter `stats`, `filteredWorkLogs`, dan `filteredAttendance` — tidak ada angka hardcoded.

### View — `js/view/`

Setiap view:

- menerima `{ vm, root }`,
- melakukan `mount()` sekali,
- berlangganan `vm.subscribe(...)`,
- merender ulang hanya bagian yang berubah menggunakan `createElement`, `textContent`, `DocumentFragment`, dan `replaceChildren`.

Tidak ada `innerHTML` untuk data pengguna, sehingga input seperti `<script>` tetap tampil sebagai teks biasa (aman dari XSS).

### Alur data

```
User input
   │  (event listener di View)
   ▼
ViewModel action  ──►  validasi (utils/validators.js)
   │                        │
   │                        ├─ gagal → return { ok:false, errors }
   ▼                        ▼
State (Proxy)  ◄──── Model (entity baru)
   │
   ├─► StorageModel.write()  →  LocalStorage
   │
   └─► dispatch CustomEvent("statechange")
             │
             ▼
       Semua View yang subscribe → render ulang bagian terkait
```

### Observable Pattern

State dibungkus `Proxy`:

```js
this.state = new Proxy(this.#state, {
  set: (target, property, value) => {
    if (Object.is(target[property], value)) return true;
    target[property] = value;
    this.#emit('statechange'); // CustomEvent
    return true;
  },
});
```

- Setiap assignment top-level (`state.workLogs = [...]`, `state.theme = 'dark'`) otomatis memicu `CustomEvent('statechange')`.
- View mendaftar lewat `vm.subscribe(fn)` dan menerima state terbaru.
- Tidak ada polling, tidak ada reload halaman, dan tidak ada render ulang seluruh dokumen.
- Collection di-update secara immutable (`[...state.workLogs, record]`) agar perubahan mudah dilacak.

### Simulasi two-way binding

- **View → ViewModel:** event `input`, `change`, dan `submit` memanggil action ViewModel (`setFilter`, `submitAttendance`, `submitWorkLog`).
- **ViewModel → View:** perubahan state memicu `statechange`; view menyinkronkan badge, statistik, feed, dan daftar riwayat.
- Contoh nyata: submit work log → record masuk state → feed dan statistik dashboard berubah tanpa reload.

---

## 5. LocalStorage

### Key yang digunakan

| Key | Isi |
|---|---|
| `dmt.session` | `{ technicianName, loggedInAt }` |
| `dmt.worklogs` | Array work log |
| `dmt.attendance` | Array attendance |
| `dmt.theme` | `"light"` atau `"dark"` (JSON string) |
| `dmt.prefs` | `{ defaultStatus, seeded }` |
| `dmt.*.corrupt` | Backup otomatis nilai yang gagal di-parse (tidak dibaca aplikasi) |

### Skema record

```json
{
  "id": "4f2c...",
  "technicianName": "Dimas Pratama",
  "status": "Present",
  "jobDesc": "Routine maintenance at Site DR-014.",
  "timestamp": "2026-11-27T01:15:00.000Z"
}
```

```json
{
  "id": "9ab1...",
  "technicianName": "Dimas Pratama",
  "status": "Present",
  "date": "2026-11-27",
  "timestamp": "2026-11-27T01:15:00.000Z"
}
```

Semua operasi lewat `StorageModel`, memakai `JSON.stringify()` / `JSON.parse()`, dan data dipulihkan saat refresh. Perubahan orientasi layar tidak menginisialisasi ulang state karena layout hanya memakai CSS media query.

---

## 6. Defensive programming

**A. Corrupted JSON**
`StorageModel.read()` menangkap error `JSON.parse`. Nilai mentah disalin ke `<key>.corrupt` (best effort), lalu fallback aman dikembalikan. ViewModel menampilkan toast error dan aplikasi tetap berjalan. Data tidak langsung dihapus.

**B. Quota exceeded**
`StorageModel.write()` mendeteksi `QuotaExceededError` (nama error, kode 22/1014, atau `NS_ERROR_DOM_QUOTA_REACHED`) dan melempar `StorageQuotaError`. ViewModel:

- tetap menyimpan perubahan di memori,
- menampilkan toast warning,
- menandai `state.storage.quotaBlocked` agar Settings menampilkan status,
- **tidak pernah** menghapus record lama untuk mengosongkan storage.

**C. Storage inconsistency / race condition**
- Semua penulisan melewati satu `StorageModel`.
- Collection ditulis utuh (last-write-wins) sehingga tidak ada penulisan parsial.
- Listener `storage` menyinkronkan perubahan dari tab lain, dengan debounce 250 ms agar burst event tidak memicu render berulang.
- Perubahan sesi dari tab lain juga diikuti (login/logout sinkron).

**D. Configuration changes**
- Refresh: sesi, tema, dan data dipulihkan dari LocalStorage.
- Rotasi layar / resize: hanya CSS yang berubah; tidak ada reinitialisasi state.
- Tema diterapkan sebelum paint lewat inline script di `<head>` untuk mencegah flash tema salah.

**Notifikasi adaptif:** `success`, `warning`, `error`, dan `info`, dengan `aria-live="polite"` (error memakai `role="alert"`).

---

## 7. Aksesibilitas dan kualitas kode

- HTML5 semantik: `header`, `nav`, `main`, `section`, `article`, `form`, `fieldset`.
- Semua input memiliki `label` eksplisit; error memakai `role="alert"` dan `aria-describedby`.
- `aria-current="page"` pada navigasi aktif, `aria-selected` pada tab, `aria-pressed` pada toggle tema.
- Fokus terlihat (`:focus-visible`), skip link, dialog dengan focus trap dan tombol Esc.
- `prefers-reduced-motion` dan `prefers-color-scheme` dihormati.
- Tidak ada variabel global yang tidak perlu; modul ES dengan import/export eksplisit.
- Semua teks dinamis dimasukkan lewat `textContent`.

---

## 8. Testing checklist

Centang setelah menjalankan lewat local server:

- [ ] 1. Aplikasi terbuka tanpa layar kosong.
- [ ] 2. Console browser tidak menampilkan error JavaScript.
- [ ] 3. Login dengan nama valid + `damara123` berhasil.
- [ ] 4. Refresh halaman → sesi tetap aktif.
- [ ] 5. Logout mengembalikan ke layar login.
- [ ] 6. Form attendance menolak field kosong dan menampilkan pesan.
- [ ] 7. Attendance tersimpan dan muncul di daftar terbaru.
- [ ] 8. Submit attendance kedua untuk teknisi + tanggal yang sama ditolak dengan toast warning.
- [ ] 9. Form work log menolak deskripsi kosong / kurang dari 5 karakter.
- [ ] 10. Work log baru langsung muncul di feed tanpa reload.
- [ ] 11. Statistik dashboard berubah sesuai data (bukan angka statis).
- [ ] 12. Halaman History menampilkan record dari LocalStorage.
- [ ] 13. Pencarian nama memfilter daftar.
- [ ] 14. Filter status dan tanggal bekerja, serta tombol Reset mengosongkan filter.
- [ ] 15. Light mode tampil benar.
- [ ] 16. Dark mode tampil benar dan kontras teks nyaman.
- [ ] 17. Tema tetap tersimpan setelah refresh (tanpa flash tema salah).
- [ ] 18. Work log tetap ada setelah refresh.
- [ ] 19. Corrupted JSON ditangani: isi `dmt.worklogs` dengan `{rusak` lewat DevTools → refresh → toast error, aplikasi tetap jalan, backup `dmt.worklogs.corrupt` terbentuk.
- [ ] 20. Quota error ditangani: simulasi dengan mengisi storage hingga penuh → toast warning, data lama tidak dihapus, UI tetap responsif.
- [ ] 21. Layout 320px, 375px, dan 480px tetap rapi.
- [ ] 22. Tidak ada horizontal scroll di semua halaman.
- [ ] 23. Pemisahan MVVM jelas: Model tanpa DOM, ViewModel tanpa HTML, View tanpa akses storage langsung.
- [ ] 24. Tidak ada framework/library eksternal di Network tab.

**Uji multi-tab:** buka dua tab, submit work log di tab A → tab B menampilkan toast "Data was refreshed from another browser tab" dan daftar ikut berubah.

**Uji corrupted JSON (DevTools):**
```js
localStorage.setItem('dmt.worklogs', '{broken json');
location.reload();
```

**Uji quota (DevTools):**
```js
// Isi storage sampai penuh, lalu submit work log.
const chunk = 'x'.repeat(1024 * 512);
for (let i = 0; i < 20; i++) localStorage.setItem('dmt.test.' + i, chunk);
```
Hapus key `dmt.test.*` setelah pengujian.

---

## 9. Batasan

- Autentikasi hanya simulasi client-side; password demo terlihat di source code.
- Data hanya tersimpan di browser yang dipakai (tidak ada backend / sinkronisasi cloud).
- LocalStorage dibatasi kuota browser (umumnya 5 MB); aplikasi tidak menghapus data otomatis.
- Export JSON adalah backup manual, bukan restore otomatis.

---

## 10. Paket ZIP

Nama file yang diminta: `UTS_<NIM>_<NamaLengkap>.zip`, berisi seluruh folder `damara-mobile-tracker` (tanpa folder pembungkus ganda). Ganti placeholder NIM dan nama sebelum dikumpulkan.
