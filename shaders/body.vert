#version 330 core
layout(location = 0) in vec2 aPos;   // page coordinates
layout(location = 1) in vec2 aUT;    // x = u (0 tail .. 1 head), y = lateral t
out vec2 vUT;
void main() {
    vec2 c = aPos / vec2(3840.0, 2160.0) * 2.0 - 1.0;
    gl_Position = vec4(c, 0.0, 1.0);
    vUT = aUT;
}
