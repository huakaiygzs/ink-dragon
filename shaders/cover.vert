#version 330 core
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 aLocal; // x = along/radius, y = across/radius, z = segment half-length/radius
out vec3 vLocal;
void main() {
    vec2 c = aPos / 2048.0 * 2.0 - 1.0;
    gl_Position = vec4(c, 0.0, 1.0);
    vLocal = aLocal;
}
