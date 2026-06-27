# AL-RISALA Restoran Menü Sistemi

Restoran masalarına QR kodla erişilen dijital menü, garson paneli ve admin yönetim panelini içeren tam kapsamlı bir restoran yönetim uygulaması.

## Run & Operate

- `PORT=8080 pnpm --filter @workspace/api-server run dev` — API sunucusunu çalıştır (port 8080)
- `PORT=24236 BASE_PATH=/ pnpm --filter @workspace/restoran-menu run dev` — Menü frontend'ini çalıştır (port 24236)
- `pnpm run typecheck` — Tüm paketlerde typecheck
- `pnpm run build` — Typecheck + build

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + Supabase (auth + storage + DB)
- Frontend: React + Vite + Tailwind CSS + Framer Motion
- Routing: Wouter
- State: React Query (@tanstack/react-query)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/restoran-menu/src/pages/menu.tsx` — Müşteri menü sayfası (QR ile erişilir)
- `artifacts/restoran-menu/src/pages/admin.tsx` — Admin paneli (Supabase auth ile giriş)
- `artifacts/restoran-menu/src/pages/waiter.tsx` — Garson paneli
- `artifacts/api-server/src/routes/` — Tüm API route'ları
- `artifacts/api-server/src/lib/db.ts` — Supabase DB işlemleri
- `artifacts/api-server/src/routes/store.ts` — In-memory store ve tipler
- `artifacts/api-server/src/routes/data/initial-data.ts` — Başlangıç menü verisi

## Architecture decisions

- Backend in-memory store + Supabase senkronizasyonu: Supabase yoksa yerelde çalışmaya devam eder
- Admin login: Supabase auth (email/password) - token olarak sabit string ("admin-token-alrisala") kullanılır
- Müşteri menüsü: `/masa/:tableId` path'i ile masa bazlı erişim, QR kod ile
- Çok dilli destek: İngilizce (en) ve Amharca (am) - tüm UI metinleri T objesiyle yönetilir
- Resim upload: Supabase Storage'a `menu-images` bucket'ı üzerinden
- Yorumlar: Sunucu yeniden başladığında `data/reviews.json`'dan yüklenir

## Product

- **Müşteri Menüsü** (`/masa/:id`): QR kodla masa numarasına göre menü, sepet, sipariş gönderme, garson çağırma, yorum yapma
- **Garson Paneli** (`/garson`): Aktif siparişleri görme, durum güncelleme, garson çağrılarını yönetme
- **Admin Paneli** (`/admin`): Menü öğesi ekleme/düzenleme/silme, kategori yönetimi, masa yönetimi + QR kod üretme, istatistikler, yorumlar, ayarlar

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` env değişkenleri olmadan Supabase bağlantısı devre dışı kalır; uygulama in-memory store ile çalışmaya devam eder
- Admin login için Supabase auth gerekli; test için Supabase projesinde bir kullanıcı oluşturulmalı
- Resim upload için Supabase'de `menu-images` ve `logos` storage bucket'ları gerekli
- API server `esbuild` ile bundle edilir; yeni route eklenince workflow restart gerekir

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
