#version 330 core
layout(location = 0) in vec2 aPos;   // page coordinates (0..3840, 0..2160, y up)
layout(location = 1) in vec2 aQ;     // seal-local coordinates in [-1,1], y up
out vec2 vQ;
void main() {
    vec2 c = aPos / vec2(3840.0, 2160.0) * 2.0 - 1.0;
    gl_Position = vec4(c, 0.0, 1.0);
    vQ = aQ;
}
