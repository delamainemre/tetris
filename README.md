# Tetris (TypeScript · React · Canvas · Tailwind)

## Kurulum ve çalıştırma

Gereksinim: Node.js 18+ (önerilen 20 LTS veya üstü).

```bash
cd tetris
npm install      # bağımlılıkları kur
npm run dev      # geliştirme sunucusu → http://localhost:5173
npm test         # birim testleri (Vitest)
npm run build    # tip kontrolü + üretim derlemesi (dist/)
npm run preview  # derlenmiş sürümü önizle
```

## Mimari

```
src/
  engine/            Saf TypeScript oyun mantığı (React/DOM bağımlılığı yok)
    types.ts         Tipler, aksiyonlar, oyun olayları
    constants.ts     Tahta boyutu, lock delay, DAS/ARR, yerçekimi formülü
    pieces.ts        Tetromino şekilleri + 4 SRS dönüş durumu (matris döndürme ile)
    srs.ts           SRS wall kick tabloları (JLSTZ, I, 180°)
    board.ts         Çarpışma, birleştirme, satır bulma/silme, drop
    randomizer.ts    Seed'lenebilir PRNG + 7-bag
    scoring.ts       Satır/T-spin puanı, combo, back-to-back
    game.ts          Game sınıfı: update(dt), DAS/ARR, lock delay, hold, T-spin tespiti, olaylar
    __tests__/       Vitest birim testleri
  audio/sound.ts     Web Audio API ile sentetik sesler (dosya yok)
  ui/
    useTetris.ts     requestAnimationFrame delta-time döngüsü, klavye, olay → ses/popup
    render.ts        Canvas çizimi (blok, ghost, satır silme flash'ı)
    components.tsx   Paneller, overlay'ler, dokunmatik butonlar
    App.tsx          Yerleşim
```

Motor, UI'ya yalnızca `press/release(action)`, `update(dt)` ve `drainEvents()` arayüzüyle bağlanır.

## Kontroller

| Tuş | Aksiyon |
| --- | --- |
| ← / → | Sola / sağa (DAS 160ms, ARR 35ms) |
| ↓ | Soft drop (hücre başı 1 puan) |
| Space | Hard drop (hücre başı 2 puan) |
| ↑ / X | Saat yönünde döndür |
| Z / Ctrl | Saat yönünün tersine döndür |
| A | 180° döndür |
| C / Shift | Hold |
| P / Esc | Duraklat |
| M | Ses aç/kapa |
| Enter / R | Başla / yeniden başla |

## Kurallar

- 10×20 görünür alan + 2 satır gizli spawn tamponu (22 satır mantıksal grid)
- 7-bag, 5 parçalık Next kuyruğu, parça başına 1 hold
- SRS + wall kick, 180° kick tablosu
- Lock delay 500ms, en fazla 15 reset (yeni en alçak satıra inince sıfırlanır)
- Her 10 satırda +1 level; yerçekimi Guideline formülü: `(0.8 − (L−1)·0.007)^(L−1)` sn/satır
- Puan (× level): Single 100, Double 300, Triple 500, Tetris 800; T-Spin 400/800/1200/1600; Mini 100/200/400
- Combo: `50 × combo × level`; Back-to-Back (Tetris / satır silen T-Spin ardışık): ×1.5
