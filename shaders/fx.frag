uniform vec2 uRes;
uniform float uT;
out vec4 fragColor;

// premultiplied "over" helper
void over(inout vec3 c, inout float a, vec3 col, float al) {
    c = col * al + c * (1.0 - al);
    a = al + a * (1.0 - al);
}

// ===========================================================================
// ACT I — the falling ink drop, crown splash, droplets and water ripples
// ===========================================================================
vec4 act1Fx(vec2 p, float t) {
    vec2 c = vec2(1920.0, 1180.0);
    float z = 1.0 + 0.115 * smoothstep(0.0, 2.65, t);
    vec2 q = c + (p - c) / z;
    vec3 oc = vec3(0.0); float oa = 0.0;

    // ---------------- falling drop ----------------
    if (t > 0.02 && t < 1.46) {
        float grow = smoothstep(0.03, 0.62, t);
        float hover = 1.0 + 0.025 * sin(t * 3.4);
        float fallP = clamp((t - 0.92) / 0.50, 0.0, 1.0);
        float dropY = 1540.0 + 7.0 * sin(t * 2.6) - 360.0 * pow(fallP, 1.85);
        float rx = 64.0 * grow * hover * (1.0 - 0.075 * fallP);
        float ry = 64.0 * grow * hover * (1.0 + 0.19 * fallP);
        vec2 dc = vec2(1920.0, dropY);
        vec2 rel = (q - dc) / vec2(rx, ry);
        float dist = length(rel);
        float sd = (dist - 1.0) * min(rx, ry); // ~px signed distance
        float present = grow * (1.0 - smoothstep(1.415, 1.455, t));

        // trailing ink veil while falling
        if (fallP > 0.02) {
            float trailW = rx * 0.75 * (1.0 - 0.55 * fallP);
            float ty = q.y - (dropY + ry * 0.6);
            float tw = smoothstep(trailW, 0.0, abs(q.x - 1920.0 + 8.0 * sin(ty * 0.03))) * smoothstep(-10.0, 20.0, ty) * exp(-max(ty, 0.0) / (150.0 * fallP));
            over(oc, oa, vec3(0.05, 0.045, 0.04), tw * 0.35 * fallP * present);
        }
        // soft wet aura
        if (sd < 80.0) {
            float aura = exp(-max(sd, 0.0) / 26.0) * 0.20 * present;
            over(oc, oa, vec3(0.30, 0.23, 0.17), aura);
            // body
            if (sd < 3.0) {
                float bodyA = smoothstep(2.4, -2.4, sd) * present;
                float edge = smoothstep(-26.0, 1.5, sd);
                float swirl = fbm3(rel * 2.1 + vec2(1.7, 3.2));
                vec3 bodyC = mix(vec3(0.030, 0.027, 0.025), vec3(0.16, 0.115, 0.070), 0.35 * edge + 0.30 * (swirl - 0.5));
                over(oc, oa, bodyC, bodyA);
                // warm bounce light on lower right rim
                float rimA = smoothstep(0.90, 0.985, dist) * smoothstep(-2.0, -26.0, sd) * smoothstep(2.0, 10.0, dot(rel / max(dist, 1e-4), vec2(0.55, -0.83)));
                over(oc, oa, vec3(0.72, 0.52, 0.27), rimA * 0.55 * present);
                // cool-white specular highlights upper-left
                vec2 u = rel;
                float h1 = length((u - vec2(-0.36, 0.42)) / vec2(0.25, 0.135));
                float h2 = length((u - vec2(-0.12, 0.62)) / vec2(0.075, 0.045));
                float h3 = length((u - vec2(0.30, -0.30)) / vec2(0.16, 0.055));
                float hl = smoothstep(1.0, 0.25, h1) * 0.82 + smoothstep(1.0, 0.3, h2) * 0.65 + smoothstep(1.0, 0.2, h3) * 0.24;
                over(oc, oa, vec3(0.98, 0.95, 0.88), clamp(hl, 0.0, 0.92) * present * smoothstep(0.0, 0.25, grow));
            }
        }
    }

    // ---------------- impact and aftermath ----------------
    float tp = t - 1.42;
    if (tp > 0.0 && tp < 1.05) {
        vec2 d = q - c;
        // concentric ripples spreading on the water plane
        {
            float rr = length(vec2(d.x / 3.05, d.y));
            float ang = atan(d.y * 3.05, d.x);
            for (int k = 0; k < 4; k++) {
                float fk = float(k);
                float baseR = 42.0 + 520.0 * pow(tp, 0.62);
                float R = baseR * (1.0 + 0.36 * fk);
                float wob = 1.0 + 0.006 * sin(ang * 9.0 + fk * 2.1 + tp * 5.0);
                float w = 2.2 + 1.6 * fk + 2.0 * exp(-tp * 5.0);
                float line = smoothstep(w, 0.0, abs(rr * wob - R));
                float broken = 0.55 + 0.45 * smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(ang * (11.0 + fk * 4.0) + fk * 1.7 + 0.8 * sin(ang * 4.0)));
                float fade = exp(-tp * (1.25 + 0.28 * fk)) * smoothstep(0.0, 0.05, tp);
                float a = line * broken * fade * (0.42 - 0.085 * fk);
                over(oc, oa, mix(vec3(0.12, 0.10, 0.085), vec3(0.35, 0.29, 0.22), 0.45), a);
            }
            // dark reflective pool right under the impact
            float pool = exp(-dot(d / vec2(330.0, 105.0), d / vec2(330.0, 105.0)) * 1.2) * exp(-tp * 1.6);
            over(oc, oa, vec3(0.50, 0.42, 0.33), pool * 0.16 * smoothstep(0.0, 0.06, tp));
        }
        // crown splash
        float env = smoothstep(0.0, 0.055, tp) * (1.0 - smoothstep(0.36, 0.82, tp));
        if (env > 0.002) {
            float R0 = 55.0 + 250.0 * pow(tp, 0.68);
            vec2 e = vec2(d.x / (1.58 * R0), d.y / (0.56 * R0));
            float r = length(e);
            float a = atan(e.y, e.x);
            if (d.y > -30.0 && r > 0.55 && r < 2.7 && d.x * d.x < 1300.0 * 1300.0) {
                // upward crown wall with discrete spires and curling tips
                float spire = max(0.0, sin(a * 9.0 + 0.72 + 0.25 * sin(tp * 7.0)));
                float spikeL = pow(spire, 1.35);
                float upperMask = smoothstep(-0.22, 0.10, e.y / max(r, 1e-3));
                float L = env * (0.18 + 1.48 * spikeL + 0.20 * pow(max(0.0, sin(a * 23.0 + 1.0)), 3.0)) * upperMask;
                float u = (r - 1.0) / max(L, 1e-4);
                float curtain = smoothstep(1.0, 0.80, r < 1.0 ? 1.0 + (1.0 - r) * 4.0 : u + 0.0) * smoothstep(-0.03, 0.05, r - 1.0);
                curtain = smoothstep(1.02, 0.78, (r - 1.0) / max(L, 1e-4)) * step(1.0, r) * step(r, 1.0 + L);
                // gaps between spires near the top
                float gapN = smoothstep(0.02, 0.35, spikeL + (1.0 - smoothstep(0.0, 0.55, (r - 1.0) / max(L, 1e-4))) * 0.7);
                float texN = 0.65 + 0.35 * fbm3(vec2(a * 9.0, r * 4.0 - tp * 9.0));
                float crownA = curtain * gapN * env * texN * 0.94;
                // thick rim around the base, rounder and wet
                float rim = smoothstep(0.085, 0.0, abs(r - 1.0)) * env * 0.95;
                // inner dark hollow
                float hollow = smoothstep(1.0, 0.45, r) * smoothstep(0.15, 0.75, u * 0.0 + env) * 0.22 * env;
                vec3 crownC = mix(vec3(0.035, 0.031, 0.028), vec3(0.20, 0.15, 0.10), 0.25 * texN + 0.25 * smoothstep(0.65, 1.0, r));
                over(oc, oa, crownC, clamp(crownA + rim + hollow, 0.0, 0.96));
            }
        }
        // inner rebound jet + droplets
        {
            float jetH = 220.0 * pow(sin(clamp(tp / 0.52, 0.0, 1.0) * PI), 0.85) * (1.0 - smoothstep(0.40, 0.52, tp));
            if (jetH > 4.0 && abs(d.x) < 60.0 && d.y > -20.0 && d.y < jetH + 40.0) {
                float wj = mix(24.0, 4.0, clamp(d.y / max(jetH, 1.0), 0.0, 1.0));
                float jx = d.x - 7.0 * sin(d.y * 0.035 + tp * 8.0);
                float ja = smoothstep(wj, wj * 0.35, abs(jx)) * smoothstep(jetH + 8.0, jetH - 26.0, d.y) * smoothstep(-12.0, 8.0, d.y);
                over(oc, oa, vec3(0.05, 0.045, 0.04), ja * 0.92 * step(0.01, jetH));
                float hd = length(vec2(jx, d.y - jetH) / vec2(15.0, 18.0));
                over(oc, oa, vec3(0.04, 0.036, 0.032), smoothstep(1.0, 0.75, hd) * 0.95 * step(0.01, jetH));
            }
        }
        // flying crown droplets
        if (tp < 0.82 && d.y > -80.0 && d.y < 720.0 && abs(d.x) < 1050.0) {
            for (int k = 0; k < 24; k++) {
                float fk = float(k);
                float a = (fk + 0.18 * sin(fk * 7.7)) / 24.0 * PI + 0.12 * sin(fk * 3.3);
                float side = (k % 2 == 0) ? 1.0 : -1.0;
                float sp = 0.55 + 0.65 * hash11(fk * 3.71 + 1.3);
                float vx = cos(a) * (300.0 + 380.0 * sp) * side;
                float vy = (260.0 + 460.0 * sp) * (0.65 + 0.35 * sin(a));
                float bx = 1.58 * 62.0 * cos(a) * side;
                float by = 0.56 * 62.0 * sin(a) + 12.0;
                vec2 pos = vec2(bx + vx * tp, by + vy * tp - 900.0 * tp * tp);
                float rad = (5.0 + 8.0 * hash11(fk * 9.1 + 2.0)) * (1.0 - 0.35 * clamp(tp, 0.0, 1.0));
                vec2 dr = (d - pos) / vec2(rad * (1.0 + 0.25 * tp * 3.0), rad * (1.0 - 0.15 * tp * 2.0));
                if (dot(dr, dr) < 2.0) {
                    float da = smoothstep(1.05, 0.62, length(dr)) * smoothstep(0.0, 0.04, tp) * (1.0 - smoothstep(0.55, 0.82, tp));
                    over(oc, oa, mix(vec3(0.035, 0.032, 0.03), vec3(0.22, 0.17, 0.12), smoothstep(0.4, 1.0, length(dr)) * 0.5), da * 0.95);
                }
            }
        }
    }
    return vec4(oc, clamp(oa, 0.0, 1.0));
}

void main() {
    vec2 p = gl_FragCoord.xy / uRes * vec2(3840.0, 2160.0);
    float t = uT;
    vec4 res = vec4(0.0);
    if (t < 3.05) res = act1Fx(p, t);
    fragColor = res;
}
