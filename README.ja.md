# shuku 祝

**紙のように舞い、箔のようにきらめく、ちぎり紙の紙吹雪。**

[デモとプレイグラウンド](https://hiroki-abe-58.github.io/shuku/) · [English](./README.md)

[![shuku のデモ](./site/public/preview.jpg)](https://hiroki-abe-58.github.io/shuku/)

shuku（祝）は Web 向けの紙吹雪ライブラリです。一枚一枚が、色紙を手でちぎった紙片です。
輪郭は不揃いで、ちぎった縁には紙の白い地がのぞきます。それぞれが向き・回転・重さ・質感を
持ち、滑空し、失速し、ひらひらと揺れながら落ち、回るたびに光を受けて表情を変えます。

- **型抜きではなく、ちぎり紙。** 不揃いな輪郭の紙片と細長い切れ端を 14 通りの形で用意
  しています。色の層がはがれた縁には白い地が残ります。
- **本物の 3D 回転。** 各ピースはクォータニオンの姿勢と角速度を持つ剛体のシートで、透視
  投影で描かれます。スプライトを潰して裏返しに見せる方式ではありません。
- **空気から生まれる揺らぎ。** 空気抵抗はピースが気流に対してどちらを向いているかで
  変わります。そのため傾いたピースは横へ滑り、落ち葉のように螺旋を描いて落ちます。
  突風も吹きます。
- **4 種類の質感をピクセル単位でライティング。** 逆光で透ける薄紙、鏡面の箔、
  ホログラムフィルム、粒ごとにまたたくグリッター。
- **リボン（紙テープ）。** 発射点からほどけ、曲がり角でしなり、ねじれて表裏を見せます。
- **目に見える奥行き。** 遠近感、被写界深度、モーションブラー、箔が光源を映した瞬間の
  レンズフレア。
- **形は自由。** ちぎり紙のほかに、星や花びらなど 9 種類の型抜きの形状があります。絵文字・
  文字・SVG パス・画像も使えます。
- **ページに優しい。** 依存ゼロ、gzip で約 20 kB。WebGL2 のインスタンシングにより数千枚を
  数回のドローコールで描き、非対応環境では Canvas 2D にフォールバックします。何も舞って
  いない間はキャンバス自体を持ちません。

## インストール

npm にはまだ公開していません。GitHub からインストールします。

```sh
npm install github:hiroki-abe-58/shuku
```

デモサイトから直接読み込むこともできます。

```html
<script type="module">
  import shuku from 'https://hiroki-abe-58.github.io/shuku/dist/shuku.js'
  shuku()
</script>

<!-- または: グローバル変数 `shuku` -->
<script src="https://hiroki-abe-58.github.io/shuku/dist/shuku.global.js"></script>
```

## 使い方

```js
import shuku from 'shuku'

// ページ中央からひと吹き
shuku()

// クリックした場所から。イベントや要素をそのまま origin に渡せる
button.addEventListener('click', (event) => {
  shuku({ origin: event, ribbons: 6, materials: ['paper', 'foil', 'holo'] })
})

// すべてのエフェクトはハンドルを返す
const show = shuku.fireworks({ shells: 8 })
await show.done   // 最後の一枚が消えたら解決
show.stop()       // 発射だけを止める。舞っているピースは最後まで落ちる
```

最初の呼び出しで、ポインターイベントを通すビューポート全面のキャンバスが追加されます。
最後の一枚が消えると、キャンバスは再びレイアウトから外れます。

## プリセット

| 呼び出し | 効果 |
| --- | --- |
| `shuku()` | 紙と箔のひと吹き |
| `shuku.popper()` | クラッカー。細い円錐状の紙吹雪とリボン |
| `shuku.cannons({ rounds })` | 画面下の両隅からの祝砲 |
| `shuku.fireworks({ shells })` | 箔とグリッターの花火。玉ごとに色が変わる |
| `shuku.rain()` | 画面幅いっぱいに、奥行きの層を作って降る紙吹雪 |
| `shuku.fountain()` | 下から噴き上がり、頭上で広がる噴水 |
| `shuku.sakura()` | そよ風に乗る桜の花びら |
| `shuku.kinpaku()` | 金箔のシャワー |

どのプリセットも下記のオプションで上書きできます。例: `shuku.rain({ colors: 'kohaku', duration: 10 })`

## オプション

### バーストのオプション

`shuku()`、`stage.burst()`、バースト系プリセットで使えます。すべて省略可能です。

| オプション | 既定値 | 意味 |
| --- | --- | --- |
| `origin` | `{ x: 0.5, y: 0.6 }` | 発射位置。ステージに対する割合、ポインターイベント、要素のいずれか。`x: [0, 1]` のように範囲を渡すと線や箱になる。`z` は奥行き（px） |
| `count` | `140` | ピースの枚数 |
| `ribbons` | `0` | リボンの本数 |
| `angle` | `90` | 発射方向（度）。90 が真上、0 が右 |
| `spread` | `70` | 発射の円錐の幅（度）。360 で全方向 |
| `velocity` | `[500, 2100]` | 初速（px/s）。数値 `v` ひとつなら `[0.35 * v, v]` |
| `size` | `[12, 22]` | ピースの長辺（px） |
| `colors` | `'festival'` | パレット名、または CSS カラーの配列 |
| `shapes` | torn ×3, sliver | 組み込み名、`defineShape` で登録した名前、任意の文字や絵文字 |
| `materials` | paper ×2, foil | `'paper'` `'foil'` `'holo'` `'glitter'`。同じ値を重ねると出やすくなる |
| `gravity` | `1` | 重力の倍率 |
| `drag` | `1` | 空気抵抗の倍率。大きいほど長く漂い、遠くへ飛ばない |
| `wind` | `0` | 一定の横風（px/s）。正の値で右向き |
| `turbulence` | `1` | 突風と揺らぎの強さ |
| `spin` | `1` | 回転速度の倍率 |
| `depth` | `0.5` | 円錐が手前と奥へどれだけ開くか（0〜1） |
| `lifetime` | `10` | ステージを出なかったピースが消えるまでの秒数 |
| `ribbonLength` | `[200, 340]` | リボンの長さ（px） |
| `ribbonWidth` | `[7, 10]` | リボンの幅（px） |

組み込み形状: `torn`（紙片）と `sliver`（細長い切れ端）は手でちぎった紙です。それぞれ
複数の形があり、ピースごとにそのうちの 1 つがランダムに選ばれます。型抜きの形状は
`rect` `square` `strip` `circle` `triangle` `diamond` `star` `heart` `petal` です。

パレット: `festival` `kohaku` `kinpaku` `sakura` `pastel` `neon` `ocean` `silver`

### ストリームのオプション

`shuku.emit()` とストリーム系プリセットでは、`count` と `ribbons` の代わりに次が使えます。

| オプション | 既定値 | 意味 |
| --- | --- | --- |
| `rate` | `60` | 1 秒あたりの枚数 |
| `ribbonRate` | `0` | 1 秒あたりのリボン本数 |
| `duration` | `3` | 出し続ける秒数。`Infinity` なら `stop()` まで |

### ステージのオプション

`createStage(options)` に渡します。ページ全体の共有ステージは `shuku.configure(options)` で
変更します。

| オプション | 既定値 | 意味 |
| --- | --- | --- |
| `target` | ビューポート全面 | 覆う要素、または描画先のキャンバス |
| `renderer` | `'auto'` | `'auto'` は WebGL2 を使い、使えなければ Canvas 2D。`'webgl'` `'canvas2d'` で固定 |
| `glints` | `1` | 光沢ピースのレンズフレアの強さ。`false` で無効 |
| `depthOfField` | `1` | ピント面から外れたピースのぼけ。`false` で無効 |
| `motionBlur` | `1` | 速いピースの流れ。`false` で無効 |
| `maxPieces` | `4000` | 同時に存在できるピースの上限。超えた分は発射されない |
| `maxRibbons` | `160` | 同時に存在できるリボンの上限 |
| `pixelRatio` | `min(devicePixelRatio, 2)` | 描画解像度の倍率 |
| `zIndex` | `2147483000` | オーバーレイキャンバスの z-index |
| `reducedMotion` | `'respect'` | 視差効果を減らす設定のユーザーにはエフェクトを出さない。`'ignore'` で無視 |
| `seed` | ランダム | 再現性のためのシード |

## 形状の追加

```js
// 絵文字と文字は登録不要
shuku({ shapes: ['🎉', '🥳', '祝'], size: [22, 34] })

// SVG パスと画像は一度登録して、名前で使う
shuku.defineShape('bolt', { path: 'M13 2 4 14h6l-1 8 9-12h-6z' })
shuku.defineShape('logo', { image: document.querySelector('#logo') })
shuku({ shapes: ['bolt', 'logo', 'star'], materials: 'foil', colors: 'kinpaku' })
```

| 種類 | フィールド |
| --- | --- |
| パス | `path`（SVG のパスデータ）、`viewBox`（既定 `[0, 0, 24, 24]`）、`aspect` |
| 文字 | `text`、`fontFamily`、`fontWeight`、`tint`（絵文字では既定でオフ） |
| 画像 | `image`（読み込み済みの画像・キャンバス・ビットマップ）、`tint`（マスクとして使う） |

`tint` が有効な形状はピースの色で塗られ、無効な形状は元の色を保ちます。どちらも選んだ
質感でライティングされます。

形状は種類ごとに（文字なら文字列ごとに）テクスチャを 1 層使い、ページが閉じられるまで
保持されます。動的に生成した文字列を次々に渡すのではなく、決まった形状の組を使って
ください。

## 演出を組み立てる

`shuku.play` は、バースト・ストリーム・タイマーをひとつのエフェクト（ひとつのハンドル）と
して実行します。プリセットもこの仕組みで書かれています。

```js
shuku.play((fx) => {
  fx.burst({ origin: { x: 0.2, y: 0.7 }, angle: 60 })
  fx.after(0.25, () => fx.burst({ origin: { x: 0.8, y: 0.7 }, angle: 120 }))
  fx.after(0.6, () => fx.emit({ origin: { x: [0, 1], y: -0.05 }, angle: 270, duration: 2 }))
})
```

`fx` には `fx.random()`（ステージにシードがあれば再現可能）と `fx.width` / `fx.height` も
あります。

## ステージ

`shuku()` はビューポート全面の共有ステージに描画します。特定の要素の中だけに降らせたい
とき、複数を同時に動かしたいとき、手動でコマ送りしたいときは、ステージを自分で作ります。

```js
import { createStage, presets } from 'shuku'

const stage = createStage({ target: document.querySelector('#card') })
stage.burst({ count: 60 })
stage.play(presets.sakura({ duration: 10 }))

stage.pause()      // 一時停止
stage.step(1 / 60) // 停止中のステージを手動で進めて 1 フレーム描く
stage.resume()
stage.clear()      // いますぐ全部消す
stage.destroy()    // キャンバスを完全に解放する
```

## アクセシビリティとパフォーマンス

- OS で「視差効果を減らす」を有効にしているユーザーにはエフェクトを出しません。ハンドルは
  即座に解決するので、`await shuku().done` はそのまま動きます。`reducedMotion: 'ignore'` は
  ユーザーが明示的に望んだ場合にだけ使ってください。
- キャンバスは `aria-hidden` で、ポインターイベントを受け取りません。
- 何も舞っていないステージのコストはゼロです。フレームループは止まり、キャンバスの
  メモリも解放されます。
- ピースは固定長のプール（`maxPieces`、`maxRibbons`）で管理されるため、ピースごとの
  メモリ確保は発生しません。
- サーバーサイドでも import できます。`document` のない環境での呼び出しは何もしません。

対応ブラウザ: WebGL2 が使える環境、つまり現行のすべてのブラウザ。WebGL2 がない場合は
Canvas 2D レンダラが同じ動きを描きます（フラットシェーディングのみで、ぼけとフレアは
ありません。ちぎり紙は輪郭だけを描き、縁の白い地は出ません）。

## 開発

```sh
npm install
npm run dev         # デモサイト（ライブリロード）
npm test            # 単体テスト（vitest）
npm run typecheck   # tsc --noEmit
npm run build       # dist/shuku.js、dist/shuku.global.js、型定義
npm run build:site  # デモサイトを site-dist/ に出力
```

## ライセンス

[MIT](./LICENSE)
