in vec3 vLocal;
out vec4 fragColor;
void main() {
    float sd = length(vec2(max(abs(vLocal.x) - vLocal.z, 0.0), vLocal.y)) - 1.0;
    float a = smoothstep(0.10, -0.34, sd);
    fragColor = vec4(1.0, 0.0, 0.0, a);
}
