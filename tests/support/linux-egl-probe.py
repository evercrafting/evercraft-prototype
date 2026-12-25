"""Diagnostic-only native EGL context and draw/readback. No installs or device changes."""
import ctypes as c
import json
import os
from pathlib import Path


def probe():
    result = {"forcedSoftware": os.environ.get("LIBGL_ALWAYS_SOFTWARE") == "1",
              "drmNodes": sorted(p.name for p in Path("/dev/dri").glob("*")),
              "context": False, "drawReadback": False, "diagnosticOnly": True}
    try:
        egl = c.CDLL("libEGL.so.1")
        gl = c.CDLL("libGLESv2.so.2")
        p, i, u = c.c_void_p, c.c_int, c.c_uint
        def bind(lib, name, restype, *args):
            fn = getattr(lib, name)
            fn.restype, fn.argtypes = restype, list(args)
            return fn
        proc = bind(egl, "eglGetProcAddress", p, c.c_char_p)
        ext = proc(b"eglGetPlatformDisplayEXT")
        if not ext:
            raise RuntimeError("EGL_EXT_platform_base unavailable")
        platform_display = c.CFUNCTYPE(p, u, p, c.POINTER(i))(ext)
        init = bind(egl, "eglInitialize", u, p, c.POINTER(i), c.POINTER(i))
        query_string = bind(egl, "eglQueryString", c.c_char_p, p, i)
        choose = bind(egl, "eglChooseConfig", u, p, c.POINTER(i), c.POINTER(p), i, c.POINTER(i))
        api = bind(egl, "eglBindAPI", u, u)
        make_surface = bind(egl, "eglCreatePbufferSurface", p, p, p, c.POINTER(i))
        make_context = bind(egl, "eglCreateContext", p, p, p, p, c.POINTER(i))
        make_current = bind(egl, "eglMakeCurrent", u, p, p, p, p)
        destroy_context = bind(egl, "eglDestroyContext", u, p, p)
        destroy_surface = bind(egl, "eglDestroySurface", u, p, p)
        terminate = bind(egl, "eglTerminate", u, p)
        get_error = bind(egl, "eglGetError", i)
        def require(ok, name):
            if not ok:
                raise RuntimeError(f"{name}: EGL error 0x{get_error():04x}")
        # Surfaceless Mesa context, not the WebKit compositor's own context.
        # Its driver and readback must be verified independently of WebGL labels.
        dpy = platform_display(0x31DD, None, None)
        major, minor = i(), i()
        require(dpy and init(dpy, c.byref(major), c.byref(minor)), "surfaceless eglInitialize")
        ctx = surf = None
        try:
            result["eglVersion"] = f"{major.value}.{minor.value}"
            decode = lambda s: s.decode("utf-8", "replace") if s else None
            result["eglVendor"] = decode(query_string(dpy, 0x3053))
            config, count = p(), i()
            attrs = (i * 13)(0x3033, 1, 0x3040, 4, 0x3024, 8, 0x3023, 8,
                              0x3022, 8, 0x3021, 8, 0x3038)
            require(choose(dpy, attrs, c.byref(config), 1, c.byref(count)) and count.value == 1,
                    "eglChooseConfig")
            require(api(0x30A0), "eglBindAPI")
            surf = make_surface(dpy, config, (i * 5)(0x3057, 16, 0x3056, 16, 0x3038))
            require(surf, "eglCreatePbufferSurface")
            ctx = make_context(dpy, config, None, (i * 3)(0x3098, 2, 0x3038))
            require(ctx, "eglCreateContext")
            require(make_current(dpy, surf, surf, ctx), "eglMakeCurrent")
            result["context"] = True
            get_string = bind(gl, "glGetString", c.c_char_p, u)
            result["glRenderer"] = decode(get_string(0x1F01))
            result["glVendor"] = decode(get_string(0x1F00))
            result["glVersion"] = decode(get_string(0x1F02))
            bind(gl, "glViewport", None, i, i, i, i)(0, 0, 16, 16)
            bind(gl, "glClearColor", None, c.c_float, c.c_float, c.c_float, c.c_float)(.25, .5, .75, 1)
            bind(gl, "glClear", None, u)(0x4000)
            bind(gl, "glFinish", None)()
            px = (c.c_ubyte * 4)()
            bind(gl, "glReadPixels", None, i, i, i, i, u, u, p)(8, 8, 1, 1, 0x1908, 0x1401, px)
            result["rgba"] = list(px)
            result["glError"] = bind(gl, "glGetError", u)()
            result["drawReadback"] = result["glError"] == 0 and all(abs(a-b) <= 2 for a,b in zip(px,[64,128,191,255]))
            # Inspect this native context while it is current; report only
            # render-node identities, never unrelated file descriptors.
            render_fds = set()
            fd_readable = True
            try:
                for fd in Path("/proc/self/fd").iterdir():
                    try:
                        device = os.readlink(fd)
                    except FileNotFoundError:
                        # The directory enumeration's own FD may have closed.
                        continue
                    except OSError:
                        fd_readable = False
                        continue
                    if device.startswith("/dev/dri/renderD") and device[16:].isdigit():
                        render_fds.add(device)
            except OSError:
                fd_readable = False
            result["renderFds"] = sorted(render_fds) if fd_readable else None
        finally:
            make_current(dpy, None, None, None)
            if ctx: destroy_context(dpy, ctx)
            if surf: destroy_surface(dpy, surf)
            terminate(dpy)
    except (OSError, RuntimeError, AttributeError) as exc:
        result["unavailable"] = str(exc)
    return result


if __name__ == "__main__":
    print("EC_LINUX_EGL " + json.dumps(probe(), sort_keys=True), flush=True)
