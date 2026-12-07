# 灯塔杯 · Lighthouse Cup

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/stellamakefun/best-soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/stellamakefun/best-soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

一座海边小城的灯塔杯决赛：**灯塔港**主场迎战**星帆联**，五人制足球，90 分钟定胜负。
原创球队、原创球场、原创音效——没有真实球队、联赛或球员的名字。

## 玩法

- **WASD / 方向键** — 带球跑动（黄圈是你控制的球员）
- **Space** — 传球给跑位最好的队友；也可以**点击队友**直接传给他
- **K / Enter** — 射门；也可以**点击球门方向**起脚
- **Shift** — 冲刺（消耗体力，体力见左下角体力条）
- **Tab** — 换人 · **M** — 静音 · **R** — 全场结束后重开

组织进攻比追着球跑更划算：无球队友会前插跑位接应，对手会逼抢拦截，
门将会封堵角度，体力见底就跑不动。射门会升起带弧线，进球后看台人群
跳动、彩带飞舞、观众欢呼。

## 本地运行

```sh
node serve.ts
# 打开 http://localhost:8080
```

纯静态文件，无构建步骤，无网络请求，无外部库：`game/index.html` 在桌面
Chrome 里离线打开就能玩。

## 结构

- `game/src/config.js` — 球场、球队、规则与调参
- `game/src/input.js` — 键盘与鼠标
- `game/src/teams.js` — 球队、阵型与球员移动
- `game/src/ball.js` — 足球物理（滚动、升起、进网）
- `game/src/ai.js` — 队友跑位、对手逼抢、门将与传球选择
- `game/src/audio.js` — WebAudio 合成音效（射门、哨声、欢呼）
- `game/src/render.js` — 球场、看台、球员、记分牌与各画面
- `game/src/shots.js` — `?shot=start|play|goal|end` 截图摆拍
- `game/src/main.js` — 比赛流程与主循环

截图：`screenshots/`（`shots.json` 记录每张图的 query）。
