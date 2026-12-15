in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
void main() {
    vec4 c = texture(uTex, vUv);
    fragColor = vec4(c.rgb, c.a);
}
