#version 330 core
out vec2 vQ;
uniform float uSpan;
void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    vec2 c = p * 2.0 - 1.0;
    vQ = c * uSpan;
    gl_Position = vec4(c, 0.0, 1.0);
}
