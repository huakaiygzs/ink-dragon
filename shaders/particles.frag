in vec3 vCol;
in float vAlpha;
out vec4 fragColor;
void main() {
    vec2 d = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(d, d);
    if (r2 > 1.0) discard;
    float soft = pow(1.0 - r2, 1.7);
    fragColor = vec4(vCol, clamp(vAlpha * soft, 0.0, 1.0));
}
