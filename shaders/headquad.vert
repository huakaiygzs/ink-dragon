#version 330 core
layout(location = 0) in vec2 aPos;   // page coords
layout(location = 1) in vec2 aQ;     // head-local coords
out vec2 vQ;
void main() {
    gl_Position = vec4(aPos / vec2(3840.0, 2160.0) * 2.0 - 1.0, 0.0, 1.0);
    vQ = aQ;
}
