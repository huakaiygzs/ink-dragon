# 墨龙 · INK DRAGON

一段 20 秒、原生 3840×2160、60 FPS 的东方水墨中国龙动画。全片每一帧画面与每一个音符都由代码实时生成：不使用任何 AI 生图 / AI 视频模型，不使用任何现成图片、视频或音乐素材。

> 一墨开天地 · 墨化山河 · 墨龙破山 · 穿云见龙 · 御龙穿行 · 游龙归墨 · 墨龙落款

## 成片规格

| 项目 | 规格 |
| --- | --- |
| 时长 | 20.0 秒（1200 帧 @ 60 FPS） |
| 分辨率 | 3840 × 2160（原生 4K，16:9） |
| 视频 | H.264 High Profile，YUV 4:2:0，BT.709 |
| 音频 | AAC 立体声 48 kHz，原创配乐 + 程序设计音效 |
| 容器 | MP4（faststart） |

成片与海报位于 `renders/` 分支（GitHub Release 同附），网页展示页见仓库根目录 `index.html`。

## 七个镜头

1. **一墨开天地（0–2.5s）** 宣纸、悬浮墨滴、加速坠落、皇冠水花、层层涟漪与 GPU 稳定流体模拟驱动的墨丝云海。
2. **墨化山河（2.5–5.0s）** 18 万墨尘从墨云中离散、翻涌并聚成层峦叠嶂；分形山脊、远近浓淡、苍松、流云、朱砂红日与仙鹤。
3. **墨龙破山（5.0–8.0s）** 山谷浓墨爆裂，百节脊柱曲线驱动的中国龙腾空而起；赤金龙鳞自首向尾逐片点亮，四足五爪、龙须鬃毛与尾鬃随动。
4. **穿云见龙（8.0–12.0s）** 云雾吞没镜头；云开之后巨龙正面冲来，金瞳燃亮，龙口怒张，龙吟与冲击波、金色火星、墨点迸散。
5. **御龙穿行（12.0–14.0s）** 贴身高速穿行于巨龙身躯，巨幅金鳞、墨色肌理与背脊在翻涌云隧中掠过。
6. **游龙归墨（14.0–17.0s）** 镜头拉远，巨龙盘旋成圆，自首至尾化作金尘与浓墨，最终沿飞行轨迹写成一笔飞白圆相。
7. **墨龙落款（17.0–20.0s）** 毛笔逐笔写出“墨龙”，朱砂篆印落下，金尘缓散，古琴泛音收束。

## 技术实现

- **渲染器** `src/main.cpp`：C++17 + EGL + OpenGL 3.3 Core（Mesa llvmpipe 软件光栅，4 核 CPU 离线逐帧渲染，无 GPU 依赖）。
- **流体** `shaders/sim_*.frag`：预计算 384×384 稳定流体（半拉格朗日平流、涡量约束、9 次 Jacobi 压力投影、螺旋墨源注入），以 32 层纹理数组按时间采样并叠加细丝扰动。
- **粒子** `shaders/particles.vert`：单次至多 18 万粒子，按镜头解析计算轨迹（墨尘聚山、破山爆散、龙吟火星、解体金尘、落款浮金）。
- **中国龙** `shaders/body.frag` / `shaders/head.frag` / `shaders/limb.frag`：170–200 段屏幕空间脊柱采样与深度分块排序；独立曲面鳞片（错位扇贝单元、逐片鎏金阈值、高光扫掠与微表面噪声）；双层腹部金甲、背脊火焰棘；正面与侧面两套 SDF 龙首（鹿角、金瞳、鼻吻、獠牙、长须、眉鬃、口舌开合）、四足五爪与尾鬃。
- **山水** `shaders/bg.frag` / `shaders/pine.frag`：七层参数化山脊、皴擦纹理、云雾留白、朱砂红日、程序化黄山松、水墨云海与云隧。
- **书法** `shaders/brush.frag` / `glyphs`：圆相为一笔飞白毛笔网格（湿边、收锋、飞白递增）；“墨龙”使用开源毛笔字体 Ma Shan Zheng 字形蒙版，叠加逐笔胶囊揭示、运笔干湿与墨晕；朱砂印为程序化金石磨损与阴刻白文。
- **后期** `shaders/final.frag`：高光泛光、4K 宣纸纤维与颗粒、暖色晕影、柔光调色。
- **声音** `src/audio_synth.py`：纯 numpy/scipy 合成 48 kHz 立体声原创配乐（古琴拨弦/泛音、古筝轮指、竹笛、弦乐、合唱、大鼓、铜锣、龙吟、水、风、毛笔、印章）。

## 复现

推送到 `main` 会触发 `.github/workflows/film.yml`：安装依赖 → 编译渲染器 → 合成音频 → 渲染静帧接触表（preview）或 4K60 成片（final）→ 将产物发布到 `renders` 分支。

本地（具备 OpenGL/EGL 的 Linux）可在 4K 下渲染：

```bash
g++ -O2 -std=c++17 src/main.cpp -o build/ink_dragon -lepoxy -lEGL
python3 src/audio_synth.py out/audio.wav
LIBGL_ALWAYS_SOFTWARE=1 GALLIUM_DRIVER=llvmpipe EGL_PLATFORM=surfaceless LP_NUM_THREADS=4 \
  ./build/ink_dragon --video --scale 1.0 --fps 60 --start 0 --end 20 \
  --crf 17 --preset slow --audio out/audio.wav --out out/ink-dragon-4k60.mp4
```

## 字体

`assets/fonts/MaShanZheng-Regular.ttf` — Ma Shan Zheng，SIL Open Font License 1.1，仅作为“墨龙”与印章的字形轮廓来源，笔触、墨色、干湿、揭示与印章均由程序生成。
