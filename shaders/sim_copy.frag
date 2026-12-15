in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSrc;
void main() {
    fragColor = texture(uSrc, vUv);
}
