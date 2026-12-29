/* グループごとに変える設定。ほかに変えるのは、画像（logo.png / demo.jpg / jk/*.jpg）と songs.json。
   配置や動きまで変えたいときは design.js を書き換える */
export const GROUP = {
  name: 'スイモアマイモン！',
  /* 半角英数字。グループごとに必ず変える（同じだと、ブラウザの保存内容が混ざる） */
  key: 'suiama',
  /* 曲を足して配り直すたびに 1 ずつ増やす（増やさないと、使ったことのある人に新しい曲が出ない） */
  version: 3,
  /* メンバーカラー。姫咲める（赤）、日乃ひまり（黄色）、水瀬くれあ（青） */
  colors: ['#F5325C', '#FFC61A', '#2FA8F0'],
  /* 完成動画の色と書体。書体は Google Fonts の名前 */
  theme: {
    base: '#FFE0EC',      /* 下半分の地の色 */
    text: '#5B1238',      /* これから流れる曲、曲名、会場 */
    done: '#A9718D',      /* 流れ終わった曲 */
    accent: '#E4004F',    /* 再生中の曲の帯、日付（ロゴの縁の色） */
    onAccent: '#FFFFFF',  /* 帯の上の文字 */
    titleFont: 'Mochiy Pop One', textFont: 'M PLUS Rounded 1c', lyricFont: 'M PLUS Rounded 1c', lyricSize: 40
  },
  /* ツールの画面の色: bg 地, pn 枠の中, on 選んでいるカット, ln 線, sub 補足の文字, y ボタン, yt ボタンの文字 */
  screen: { bg: '#2a0a1e', pn: '#3d1230', on: '#5a1a46', ln: '#7d3a63', sub: '#f3c3da', y: '#ff9ac4', yt: '#3a0620' },
  /* 完成動画の大きさ。video は上のライブ映像の高さ。変えるときは design.js の配置も直す（偶数にする） */
  size: { width: 1080, height: 1350, video: 608 },
  /* [アルバム名, [[曲名, ジャケットのファイル名（拡張子なし）], …]]。上から順に並ぶ */
  albums: [
    ['スイモアマイモン！の曲', [
      ['恋はキュン予報', 'logo'], ['トロピカーナ', 'logo'], ['Question♡ワタシ検定!', 'logo'],
      ['好きMORE!甘いMORE!', 'logo'], ['YUMEMITYAINA', 'logo'], ['Habitable Zone', 'logo'],
      ['PaPiPuPePONG', 'logo'], ['放課後シャングリラ', 'logo'], ['Sister', 'logo'], ['Sweet♡Secret', 'logo'], ['START!', 'logo']
    ]]
  ],
  /* 音源のファイル名と曲名が大きく違うとき: { 半角小文字のファイル名: '曲名' } */
  alias: { 'houkagoshangrila': '放課後シャングリラ', 'questionwatashikentei': 'Question♡ワタシ検定!', 'sukimoreamaimore': '好きMORE!甘いMORE!', 'tropicana': 'トロピカーナ', 'koihakyunyohou': '恋はキュン予報' }
};
