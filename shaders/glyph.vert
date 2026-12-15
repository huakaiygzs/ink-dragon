#version 330 core
layout(location = 0) in vec2 aPos;   // logical canvas coords
layout(location = 1) in vec2 aUv;    // glyph texture uv
out vec2 vUv;
out vec2 vCanvas;
void main() {
    vec2 c = aPos / 2048.0 * 2.0 - 1.0;
    gl_Position = vec4(c, 0.0, 1.0);
    vUv = aUv;
    vCanvas = aPos / 2048.0;
}
