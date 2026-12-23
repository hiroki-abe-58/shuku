# shuku 祝

**紙のように舞い、箔のようにきらめく、ちぎり紙の紙吹雪。そして花火、手持ち花火、天灯、
風船、シャボン玉。**

[デモとプレイグラウンド](https://hiroki-abe-58.github.io/shuku/) · [English](./README.md)

[![shuku のデモ](./site/public/preview.jpg)](https://hiroki-abe-58.github.io/shuku/)

shuku（祝）は Web 向けのお祝いエフェクトのライブラリです。出発点は紙吹雪で、一枚一枚が
色紙を手でちぎった紙片です。輪郭は不揃いで、ちぎった縁には紙の白い地がのぞきます。
それぞれが向き・回転・重さ・質感を持ち、滑空し、失速し、ひらひらと揺れながら落ち、回る
たびに光を受けて表情を変えます。紙に加えて、光（昇って開き、尾を引く花火）と空気（浮かぶ
もの）のエフェクトがあります。

プリセットを 6 つ、黒いページの上でそれぞれ 1 回呼び出して録画したものです。

| | |
| :---: | :---: |
| ![Fireworks: 箔とグリッターの花火](./docs/gifs/fireworks.gif)<br>**Fireworks** `shuku.fireworks()` | ![Cannons: 両隅からの紙吹雪とリボンの祝砲](./docs/gifs/cannons.gif)<br>**Cannons** `shuku.cannons()` |
| ![Shooting stars: 空を横切る流れ星](./docs/gifs/comets.gif)<br>**Shooting stars** `shuku.comets()` | ![Sky lanterns: 昇っていく天灯](./docs/gifs/lanterns.gif)<br>**Sky lanterns** `shuku.lanterns()` |
| ![Balloons: 紐を引いて昇る風船](./docs/gifs/balloons.gif)<br>**Balloons** `shuku.balloons()` | ![Hanabi: 昇って開く打ち上げ花火](./docs/gifs/hanabi.gif)<br>**Hanabi** `shuku.hanabi()` |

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
- **火らしく振る舞う火。** 火花は、芯が白く焼けた光の点です。それを花火にするのは、火花が
  残していくものです。飛びながら落とす火の粉と、燃え尽きるときに割れて生まれる次の火花。
  この分裂は何世代でも重ねられます。
- **夜を呼べる。** 光には闇が要ります。演出が続いている間だけページの背景を暗くできるので、
  花火は白いページでも黒いページでも映えます。
- **浮かぶもの。** 紐を引く艶やかな風船、膜が虹色に揺らいで弾けるシャボン玉、内側から灯る
  紙の天灯。紙吹雪と同じ風に運ばれます。
- **ページに優しい。** 依存ゼロ、gzip で約 30 kB。WebGL2 のインスタンシングにより
  数千の紙片や火花を数回のドローコールで描き、非対応環境では Canvas 2D にフォールバック
  します。何も舞っていない間はキャンバス自体を持ちません。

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

### 紙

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

紙のプリセットは、下記のバーストまたはストリームのオプションで上書きできます。
例: `shuku.rain({ colors: 'kohaku', duration: 10 })`

### 光

| 呼び出し | 効果 |
| --- | --- |
| `shuku.hanabi({ shells, styles, colors, origin, interval, dim })` | 打ち上げ花火。玉がステージの下から昇って開く |
| `shuku.senko({ origin, scale, duration, colors, dim })` | 線香花火。火の玉から松葉のように枝分かれする火花が飛び、やがて柳になり、散る |
| `shuku.sparkler({ origin, scale, duration, colors, dim })` | 手持ち花火。白く硬い光の点が、はぜる火花を吐く |
| `shuku.pyro({ jets, duration, colors, dim })` | 噴出花火。舞台演出のように床から火花が噴き上がる |
| `shuku.niagara({ duration, colors, dim })` | ナイアガラ。上に張った線から火の滝が流れ落ちる |
| `shuku.comets({ count, colors, dim })` | 流れ星。きらめきを落としながら空を横切る |
| `shuku.kirakira({ origin, radius, rate, duration, size, colors, dim })` | きらきら。四方に光芒の伸びる光が、一か所の周り、またはステージ全体でまたたく |

`hanabi` には 8 種類の玉があり、花火師の呼び名をそのまま使っています。`styles` で選べます。

| スタイル | 内容 |
| --- | --- |
| `kiku` 菊 | 金の尾を引いて開き、先端で色が変わる |
| `botan` 牡丹 | 芯のまわりに尾を引かない色の玉が開き、最後にはぜる |
| `yanagi` 柳 | 長い金の尾がしだれて残る |
| `yashi` 椰子 | 太い腕が数本だけ伸びる |
| `senrin` 千輪 | 少し遅れて、小さな花がいくつも開く |
| `dosei` 土星 | 玉のまわりに輪がかかる |
| `heart` | 星で描くハート |
| `tenmetsu` 点滅 | 明滅する銀がゆっくり降る |

火を使うプリセットは、再生中だけページを暗くします（`dim`、0〜1）。白の上では光が見えない
ためです。暗いページではほとんど変化がわかりません。ページをそのままにしたいときは
`dim: 0` を渡してください。`kirakira` だけは例外で、白いページでも見える濃い金色を使うため、
既定では暗くしません。

`senko` と `sparkler` は決まった時間だけ燃えるので、`duration` は有限の値にしてください。
`pyro` `niagara` `kirakira` は `duration: Infinity` を渡すと `stop()` まで続きます。

以前からある `shuku.fireworks()` はそのまま残っていて、こちらは紙でできています（箔と
グリッターの玉）。光でできているのが `hanabi` です。

### 空気

| 呼び出し | 効果 |
| --- | --- |
| `shuku.balloons()` | 風船。ステージの下から放たれ、紐を引いて昇る |
| `shuku.bubbles()` | シャボン玉。虹色に揺らぎ、漂い、弾ける |
| `shuku.lanterns({ dim })` | 天灯。ひとつひとつに火を灯した紙のランタンが闇に昇っていく |
| `shuku.hearts()` | 一か所から立ちのぼるハート。配信のリアクションのように使える。`shapes` には任意の形状や絵文字を渡せる: `shuku.hearts({ origin: event, shapes: ['👏', '🎉'] })` |

これらは[浮かぶもののオプション](#浮かぶもののオプション)で上書きできます。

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

パレット: `festival` `kohaku` `kinpaku` `sakura` `pastel` `neon` `ocean` `silver`。光のための
パレットとして `hanabi`（花火の色）、`hinoko`（火の粉）、`akari`（灯り）もあります。

### ストリームのオプション

`shuku.emit()` とストリーム系プリセットでは、`count` と `ribbons` の代わりに次が使えます。

| オプション | 既定値 | 意味 |
| --- | --- | --- |
| `rate` | `60` | 1 秒あたりの枚数 |
| `ribbonRate` | `0` | 1 秒あたりのリボン本数 |
| `duration` | `3` | 出し続ける秒数。`Infinity` なら `stop()` まで |

### 火花のオプション

[`shuku.play()`](#演出を組み立てる) の中の `fx.sparks()` で使います。`trail`（飛びながら
落とす火花）と `then`（燃え尽きるときに割れて生まれる火花）にも、同じオプションを入れ子で
渡せます。

| オプション | 既定値 | 意味 |
| --- | --- | --- |
| `origin` | `{ x: 0.5, y: 0.5 }` | 発射位置。バーストと同じ指定方法 |
| `count` | `60` | 一度に放つ数。`rate` を指定したときは `0`。`then` の中では `12` |
| `rate` | `0` | 1 秒あたりの数。`duration` 秒間続く（既定 `3`）。`trail` の中では 1 秒あたりに落とす数で、既定 `40` |
| `angle` | `90` | 発射方向（度）。`trail` と `then` の中では親の進行方向から測り、既定は `0`（まっすぐ前） |
| `spread` | `360` | 発射の円錐の幅（度） |
| `pattern` | `'cone'` | `'cone'` は円錐を均等に埋める。`'ring'` `'heart'` `'star'` は、飛ぶにつれて開く輪郭に沿って並べる |
| `velocity` | `[120, 520]` | 初速（px/s）。火花はおよそ `velocity / (1.7 × drag)` px 先で止まる |
| `inherit` | `0.15` | `trail` と `then` の中で、親の速度を引き継ぐ割合 |
| `colors` | `'hanabi'` | パレット名、または CSS カラーの配列。`trail` と `then` の中では親の色が既定 |
| `size` | `[2.5, 4]` | 火花の明るい芯の直径（px）。星と輪では全体の直径 |
| `lifetime` | `[0.8, 1.4]` | 燃えている秒数。数値ひとつなら前後 15 % の幅を持たせる |
| `gravity` | `0.12` | 重力の倍率。火花は軽い |
| `drag` | `1` | 空気抵抗の倍率 |
| `wind` | `0` | 一定の横風（px/s） |
| `depth` | `0.6` | 円錐が手前と奥へどれだけ開くか（0〜1） |
| `look` | `'spark'` | `'spark'` は動くと尾を引く光の点、`'star'` は四方に光芒の伸びる光、`'ring'` は中空の輪 |
| `glow` | `1` | 明るさ |
| `twinkle` | `0` | 明滅の強さ（0〜1） |
| `streak` | `0.035` | 長時間露光のように、何秒ぶんの軌跡を引き伸ばして描くか |
| `fade` | `0.5` | 寿命のうち消えていく時間の割合。`[入り, 消え]` でも指定できる |
| `grow` | `1` | 寿命の終わりの大きさ（始まりに対する倍率） |
| `trail` | なし | 飛びながら落とす火花。火花のオプションに `rate` を加えたもの |
| `then` | なし | 燃え尽きるときに割れて生まれる火花。火花のオプションに `count` を加えたもの。配列で渡すと同時に複数の割れ方をする |

### 浮かぶもののオプション

`fx.floaters()` と、プリセットの `balloons` `bubbles` `lanterns` `hearts` で使います。

| オプション | 既定値 | 意味 |
| --- | --- | --- |
| `origin` | `{ x: [0.06, 0.94], y: 1.12 }` | 出発位置。既定ではステージのすぐ下 |
| `kind` | `'balloon'` | `'balloon'` `'bubble'` `'lantern'`、または任意の形状や絵文字を浮かべる `'shape'`。配列で混ぜられる |
| `shapes` | `'heart'` | `'shape'` の中身。紙吹雪と同じ指定方法 |
| `count` | `12` | 一度に放つ数。`rate` を指定したときは `0` |
| `rate` | `0` | 1 秒あたりに放つ数。`duration` 秒間続く（既定 `3`） |
| `size` | `[46, 74]` | 幅（px） |
| `colors` | `'festival'` | パレット名、または CSS カラーの配列 |
| `rise` | `[70, 130]` | 空気に乗ってから昇る速さ（px/s） |
| `angle` `spread` `velocity` `depth` | `90` `40` `0` `0.5` | 放つときに押し出す場合の向き・広がり・速さ・奥行き |
| `wind` | `0` | 一定の横風（px/s） |
| `turbulence` | `1` | 運ぶ風の揺らぎの強さ |
| `sway` | `1` | 自分で左右に揺れる幅 |
| `lifetime` | `30` | ステージを出なかった場合に消えるまでの秒数。シャボン玉は弾け、ほかは薄れて消える |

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
| `maxSparks` | `12000` | 同時に存在できる火花の上限。尾の火の粉も含む |
| `maxFloaters` | `240` | 同時に存在できる風船・シャボン玉・天灯・浮かぶ形状の上限 |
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

光と空気のエフェクトは、さらに 3 つの呼び出しで組み立てます。`fx.sparks()`、
`fx.floaters()`、`fx.dim()` です。火花には、残していくもの（`trail`）と、次に変わるもの
（`then`）を指定でき、入れ子にもできます。

```js
shuku.play((fx) => {
  fx.dim(0.6) // このエフェクトが続く間、ページを暗くする
  fx.sparks({
    origin: { x: 0.5, y: 0.4 },
    count: 80,
    velocity: [300, 420],
    colors: ['#ffd27a'],
    trail: { rate: 40 },                                           // 金の尾
    then: { count: 6, colors: ['#7df9ff'], velocity: [40, 160] },  // 青い先端
  })
  fx.floaters({ kind: 'lantern', rate: 3, duration: 4 })
})
```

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
- すべて固定長のプール（`maxPieces`、`maxRibbons`、`maxSparks`、`maxFloaters`）で管理される
  ため、ピースごとのメモリ確保は発生しません。いちばん大きい火花のプールは、そのステージが
  初めて火花を出すときに確保されます。
- サーバーサイドでも import できます。`document` のない環境での呼び出しは何もしません。

対応ブラウザ: WebGL2 が使える環境、つまり現行のすべてのブラウザ。WebGL2 がない場合は
Canvas 2D レンダラが同じ動きを描きます（フラットシェーディングのみで、ぼけとフレアは
ありません。ちぎり紙は輪郭だけを描き、縁の白い地は出ません。火花は光彩のない線になり、
風船・シャボン玉・天灯は平面的な切り絵になります）。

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
