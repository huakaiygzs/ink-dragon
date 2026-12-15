#version 330 core
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 aLocal; // x along/radius, y across/radius, z half-length/radius
layout(location = 2) in vec2 aSU;    // x style (0 limb, 1 claw, 2 streamer), y chain u (0..1)
out vec3 vLocal;
out vec2 vSU;
void main() {
    gl_Position = vec4(aPos / vec2(3840.0, 2160.0) * 2.0 - 1.0, 0.0, 1.0);
    vLocal = aLocal;
    vSU = aSU;
}
