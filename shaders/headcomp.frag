in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform float uAlpha;
void main() {
    fragColor = texture(uTex, vUv) * uAlpha;
}
