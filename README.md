# ferhatbaydir.com.tr

Kişisel sitem. Sayfanın kendisi bir duvar: sarı bir ethernet kablosu adımı yazar, siz kaydırdıkça önünüzden döşenir, 48 portlu switch'e takılır; oradan çıkan mavi kablo da iletişim bölümündeki prizde biter.

## Çalıştırma

```bash
npm install
npm run dev
```

`npm run build` çıktıyı `dist/` klasörüne yazar. Vercel `main` dalını yayınlar.

## Nerede ne var

| Dosya | İçerik |
| --- | --- |
| `index.html` | Bütün metinler. Proje, deneyim ya da belge eklemek için yalnızca burası değişir. |
| `src/style.css` | Renkler, yerleşim, ışık kapalı hâli |
| `src/main.js` | Düğmeler, lab konuları, yayın hattı simülasyonu |
| `src/world/` | three.js sahnesi: kablo, fiş, switch, fabrika maketi, priz |
| `public/Ferhat_Baydir_CV.pdf` | CV. Güncellemek için aynı adla değiştirin. |

## Kablonun yolu

1 sahne birimi 1 CSS pikseli. HTML'deki `<i data-wp="a">` işaretleri sarı kablonun, `data-wp="b"` işaretleri mavi kablonun geçeceği noktalardır. `--x` ve `--y` bölümün yüzdesi, `--mx` ve `--my` aynı noktanın telefondaki yeridir. `data-slot` taşıyan kutular 3B nesnelerin oturacağı yerdir.

WebGL açılmazsa site düz sayfa olarak çalışır. Hareket azaltma tercihi açıksa kablo animasyonsuz gelir.
