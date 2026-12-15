#version 330 core
layout(location = 0) in vec2 aPos;   // logical brush-canvas coordinates (0..2048)
layout(location = 1) in float aU;    // 0..1 along the stroke
layout(location = 2) in float aT;    // lateral coordinate measured in stroke half-widths
out float vU;
out float vT;
void main() {
    vec2 c = aPos / 2048.0 * 2.0 - 1.0;
    gl_Position = vec4(c, 0.0, 1.0);
    vU = aU;
    vT = aT;
}
