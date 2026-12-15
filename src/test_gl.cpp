// Minimal EGL + OpenGL probe used to validate the headless render environment.
#include <EGL/egl.h>
#include <GL/glew.h>
#include <cstdio>
#include <vector>
#include <chrono>

int main() {
    EGLDisplay dpy = eglGetDisplay(EGL_DEFAULT_DISPLAY);
    if (dpy == EGL_NO_DISPLAY) { printf("no display\n"); return 1; }
    EGLint maj, min;
    if (!eglInitialize(dpy, &maj, &min)) { printf("egl init failed 0x%x\n", eglGetError()); return 1; }
    printf("EGL %d.%d vendor=%s\n", maj, min, eglQueryString(dpy, EGL_VENDOR));
    eglBindAPI(EGL_OPENGL_API);
    EGLint cfgAttr[] = {
        EGL_SURFACE_TYPE, EGL_PBUFFER_BIT,
        EGL_RENDERABLE_TYPE, EGL_OPENGL_BIT,
        EGL_RED_SIZE, 8, EGL_GREEN_SIZE, 8, EGL_BLUE_SIZE, 8, EGL_ALPHA_SIZE, 8,
        EGL_DEPTH_SIZE, 24,
        EGL_NONE
    };
    EGLConfig cfg; EGLint ncfg = 0;
    if (!eglChooseConfig(dpy, cfgAttr, &cfg, 1, &ncfg) || ncfg < 1) { printf("no config\n"); return 1; }
    EGLint pbAttr[] = { EGL_WIDTH, 64, EGL_HEIGHT, 64, EGL_NONE };
    EGLSurface surf = eglCreatePbufferSurface(dpy, cfg, pbAttr);
    EGLint ctxAttr[] = {
        EGL_CONTEXT_MAJOR_VERSION, 3,
        EGL_CONTEXT_MINOR_VERSION, 3,
        EGL_CONTEXT_OPENGL_PROFILE_MASK, EGL_CONTEXT_OPENGL_CORE_PROFILE_BIT,
        EGL_NONE
    };
    EGLContext ctx = eglCreateContext(dpy, cfg, EGL_NO_CONTEXT, ctxAttr);
    if (ctx == EGL_NO_CONTEXT) { printf("no context 0x%x\n", eglGetError()); return 1; }
    if (!eglMakeCurrent(dpy, surf, surf, ctx)) { printf("make current failed 0x%x\n", eglGetError()); return 1; }
    glewExperimental = GL_TRUE;
    GLenum g = glewInit();
    if (g != GLEW_OK) { printf("glew err %s\n", glewGetErrorString(g)); return 1; }
    printf("GL_VERSION=%s\nGL_RENDERER=%s\nGL_VENDOR=%s\n", glGetString(GL_VERSION), glGetString(GL_RENDERER), glGetString(GL_VENDOR));

    // 4K FBO + moderately heavy fullscreen shader timing test.
    const int W = 3840, H = 2160;
    GLuint fbo, tex;
    glGenFramebuffers(1, &fbo); glBindFramebuffer(GL_FRAMEBUFFER, fbo);
    glGenTextures(1, &tex); glBindTexture(GL_TEXTURE_2D, tex);
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, W, H, 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
    glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, tex, 0);
    printf("fbo status 0x%x\n", glCheckFramebufferStatus(GL_FRAMEBUFFER));

    auto compile = [](GLenum type, const char* src){
        GLuint s = glCreateShader(type); glShaderSource(s, 1, &src, nullptr); glCompileShader(s);
        GLint ok = 0; glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
        char log[2048]; glGetShaderInfoLog(s, 2048, nullptr, log);
        if (!ok) printf("compile error: %s\n", log);
        return s;
    };
    const char* vs = "#version 330 core\nout vec2 uv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv=p; gl_Position=vec4(p*2.0-1.0,0,1); }\n";
    const char* fs = "#version 330 core\nin vec2 uv; out vec4 o; uniform float uT;\n"
        "float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }\n"
        "float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }\n"
        "float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<6;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }\n"
        "void main(){ vec2 p=uv*vec2(3.0,1.7)+uT; float m=fbm(p+fbm(p*2.0)); o=vec4(vec3(m),1.0); }\n";
    GLuint prog = glCreateProgram();
    GLuint v = compile(GL_VERTEX_SHADER, vs), f = compile(GL_FRAGMENT_SHADER, fs);
    glAttachShader(prog, v); glAttachShader(prog, f); glLinkProgram(prog);
    GLint ok = 0; glGetProgramiv(prog, GL_LINK_STATUS, &ok); char log[2048]; glGetProgramInfoLog(prog, 2048, nullptr, log);
    if (!ok) printf("link error: %s\n", log);
    glUseProgram(prog);
    GLuint vao; glGenVertexArrays(1, &vao); glBindVertexArray(vao);
    glViewport(0, 0, W, H);
    std::vector<unsigned char> px((size_t)W * H * 3);
    for (int i = 0; i < 3; ++i) {
        auto t0 = std::chrono::steady_clock::now();
        glUniform1f(glGetUniformLocation(prog, "uT"), i * 0.3f);
        glDrawArrays(GL_TRIANGLES, 0, 3);
        glReadPixels(0, 0, W, H, GL_RGB, GL_UNSIGNED_BYTE, px.data());
        auto t1 = std::chrono::steady_clock::now();
        double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
        long long sum = 0; for (size_t k = 0; k < px.size(); k += 997) sum += px[k];
        printf("4K 6-octave fbm frame %d: %.1f ms (checksum %lld)\n", i, ms, sum);
    }
    return 0;
}
