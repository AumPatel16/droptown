/* A tiny WebGL2 renderer: coloured meshes, one sun with soft shadows, haze and glow. No libraries. */
(function (root) {
  'use strict';

  // ---------- maths ----------
  var M = {
    ident: function () { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; },
    mul: function (a, b) {
      var o = new Array(16);
      for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
      return o;
    },
    persp: function (fov, asp, n, f, ox, oy) { // ox, oy shift the picture (in screen halves) to leave room for panels
      var t = 1 / Math.tan(fov / 2);
      return [t/asp,0,0,0, 0,t,0,0, -(ox||0),-(oy||0),(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0];
    },
    ortho: function (s, n, f) { return [1/s,0,0,0, 0,1/s,0,0, 0,0,2/(n-f),0, 0,0,(f+n)/(n-f),1]; },
    look: function (e, c, u) {
      var z = V.norm(V.sub(e, c)), x = V.norm(V.cross(u, z)), y = V.cross(z, x);
      return [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -V.dot(x,e),-V.dot(y,e),-V.dot(z,e),1];
    },
    trs: function (p, q, s) { // position, quaternion, scale (number or [x,y,z])
      var x=q[0],y=q[1],z=q[2],w=q[3], a=typeof s==='number'?[s,s,s]:s;
      return [(1-2*(y*y+z*z))*a[0],2*(x*y+z*w)*a[0],2*(x*z-y*w)*a[0],0, 2*(x*y-z*w)*a[1],(1-2*(x*x+z*z))*a[1],2*(y*z+x*w)*a[1],0,
              2*(x*z+y*w)*a[2],2*(y*z-x*w)*a[2],(1-2*(x*x+y*y))*a[2],0, p[0],p[1],p[2],1];
    },
    point: function (m, p) {
      var w = m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];
      return [(m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w, (m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w, (m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14])/w, w];
    },
    inv: function (m) {
      var r=new Array(16),a=m,b00=a[0]*a[5]-a[1]*a[4],b01=a[0]*a[6]-a[2]*a[4],b02=a[0]*a[7]-a[3]*a[4],b03=a[1]*a[6]-a[2]*a[5],b04=a[1]*a[7]-a[3]*a[5],b05=a[2]*a[7]-a[3]*a[6],
        b06=a[8]*a[13]-a[9]*a[12],b07=a[8]*a[14]-a[10]*a[12],b08=a[8]*a[15]-a[11]*a[12],b09=a[9]*a[14]-a[10]*a[13],b10=a[9]*a[15]-a[11]*a[13],b11=a[10]*a[15]-a[11]*a[14];
      var d=1/(b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06);
      r[0]=(a[5]*b11-a[6]*b10+a[7]*b09)*d;r[1]=(a[2]*b10-a[1]*b11-a[3]*b09)*d;r[2]=(a[13]*b05-a[14]*b04+a[15]*b03)*d;r[3]=(a[10]*b04-a[9]*b05-a[11]*b03)*d;
      r[4]=(a[6]*b08-a[4]*b11-a[7]*b07)*d;r[5]=(a[0]*b11-a[2]*b08+a[3]*b07)*d;r[6]=(a[14]*b02-a[12]*b05-a[15]*b01)*d;r[7]=(a[8]*b05-a[10]*b02+a[11]*b01)*d;
      r[8]=(a[4]*b10-a[5]*b08+a[7]*b06)*d;r[9]=(a[1]*b08-a[0]*b10-a[3]*b06)*d;r[10]=(a[12]*b04-a[13]*b02+a[15]*b00)*d;r[11]=(a[9]*b02-a[8]*b04-a[11]*b00)*d;
      r[12]=(a[5]*b07-a[4]*b09-a[6]*b06)*d;r[13]=(a[0]*b09-a[1]*b07+a[2]*b06)*d;r[14]=(a[13]*b01-a[12]*b03-a[14]*b00)*d;r[15]=(a[8]*b03-a[9]*b01+a[10]*b00)*d;
      return r;
    }
  };
  var V = {
    add: function (a, b) { return [a[0]+b[0],a[1]+b[1],a[2]+b[2]]; }, sub: function (a, b) { return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; },
    mul: function (a, s) { return [a[0]*s,a[1]*s,a[2]*s]; }, dot: function (a, b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; },
    cross: function (a, b) { return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]; },
    len: function (a) { return Math.sqrt(V.dot(a, a)); }, norm: function (a) { return V.mul(a, 1 / (V.len(a) || 1)); },
    mix: function (a, b, t) { return a.map(function (x, i) { return x + (b[i] - x) * t; }); }
  };
  var Q = {
    axis: function (a, r) { var s = Math.sin(r / 2); a = V.norm(a); return [a[0]*s, a[1]*s, a[2]*s, Math.cos(r / 2)]; },
    mul: function (a, b) { return [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0], a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]; },
    id: [0, 0, 0, 1]
  };

  // ---------- mesh building ----------
  // Material: 0 plain, 1 player-tinted, 2 window (lit at night), 3 always glowing
  function lin(hex) {
    if (typeof hex !== 'string') return hex;
    var n = parseInt(hex.slice(1), 16);
    return [n >> 16, n >> 8 & 255, n & 255].map(function (c) { return Math.pow(c / 255, 2.2); });
  }
  function Mesh() { this.v = []; this.stack = [M.ident()]; }
  Mesh.prototype = {
    push: function (p, q, s) { this.stack.push(M.mul(this.stack[this.stack.length - 1], M.trs(p || [0,0,0], q || Q.id, s || 1))); return this; },
    pop: function () { this.stack.pop(); return this; },
    vert: function (p, n, c, m) {
      var t = this.stack[this.stack.length - 1], a = M.point(t, p);
      var b = V.norm([t[0]*n[0]+t[4]*n[1]+t[8]*n[2], t[1]*n[0]+t[5]*n[1]+t[9]*n[2], t[2]*n[0]+t[6]*n[1]+t[10]*n[2]]);
      this.v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], m || 0);
    },
    tri: function (a, b, c, col, m) { var n = V.norm(V.cross(V.sub(b, a), V.sub(c, a))); this.vert(a, n, col, m); this.vert(b, n, col, m); this.vert(c, n, col, m); },
    quad: function (a, b, c, d, col, m) { this.tri(a, b, c, col, m); this.tri(a, c, d, col, m); },
    // box standing on y; taper shrinks the top
    box: function (x, y, z, w, h, d, col, m, taper) {
      col = lin(col); var a = w/2, b = d/2, t = taper === undefined ? 1 : taper, A = a*t, B = b*t, Y = y + h;
      var p = [[x-a,y,z-b],[x+a,y,z-b],[x+a,y,z+b],[x-a,y,z+b],[x-A,Y,z-B],[x+A,Y,z-B],[x+A,Y,z+B],[x-A,Y,z+B]];
      this.quad(p[3],p[2],p[6],p[7],col,m); this.quad(p[1],p[0],p[4],p[5],col,m); this.quad(p[2],p[1],p[5],p[6],col,m); this.quad(p[0],p[3],p[7],p[4],col,m);
      this.quad(p[7],p[6],p[5],p[4],col,m); this.quad(p[0],p[1],p[2],p[3],col,m); return this;
    },
    gable: function (x, y, z, w, h, d, col, m) { // roof with its ridge along x
      col = lin(col); var a = w/2, b = d/2, r = [[x-a,y+h,z],[x+a,y+h,z]], p = [[x-a,y,z-b],[x+a,y,z-b],[x+a,y,z+b],[x-a,y,z+b]];
      this.quad(p[3],p[2],r[1],r[0],col,m); this.quad(p[1],p[0],r[0],r[1],col,m); this.tri(p[2],p[1],r[1],col,m); this.tri(p[0],p[3],r[0],col,m); this.quad(p[0],p[1],p[2],p[3],col,m); return this;
    },
    cyl: function (x, y, z, r0, r1, h, seg, col, m, flat) {
      var fn = typeof col === 'function' ? col : null, sl = (r0 - r1) / h; if (!fn) col = lin(col);
      for (var i = 0; i < seg; i++) {
        if (fn) col = lin(fn(i));
        var a = i/seg*6.28319, b = (i+1)/seg*6.28319, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        var p = [x+ca*r0,y,z+sa*r0], q = [x+cb*r0,y,z+sb*r0], u = [x+cb*r1,y+h,z+sb*r1], w = [x+ca*r1,y+h,z+sa*r1];
        if (flat) { if (r1 > 0.0001) this.quad(q, p, w, u, col, m); else this.tri(q, p, w, col, m); }
        else {
          var na = V.norm([ca, sl, sa]), nb = V.norm([cb, sl, sb]);
          this.vert(q,nb,col,m); this.vert(p,na,col,m); this.vert(w,na,col,m); this.vert(q,nb,col,m); this.vert(w,na,col,m); this.vert(u,nb,col,m);
        }
        if (r1 > 0.0001) this.tri([x,y+h,z], u, w, col, m);
        if (r0 > 0.0001) this.tri([x,y,z], p, q, col, m);
      }
      return this;
    },
    // sphere, or part of one (from latitude lo to hi, in -1..1 of a half turn); colour may be a function of (longitude index)
    ball: function (x, y, z, r, seg, col, m, sy, lo, hi) {
      sy = sy || 1; lo = lo === undefined ? -1 : lo; hi = hi === undefined ? 1 : hi;
      var rows = Math.max(3, Math.round(seg / 2 * (hi - lo) / 2)), self = this, fn = typeof col === 'function' ? col : null, base = fn ? null : lin(col);
      function P(i, j) { var t = (lo + (hi - lo) * j / rows) * 1.5708, a = i / seg * 6.28319; return [Math.cos(t)*Math.cos(a), Math.sin(t), Math.cos(t)*Math.sin(a)]; }
      for (var j = 0; j < rows; j++) for (var i = 0; i < seg; i++) {
        var c = fn ? lin(fn(i, j)) : base, mm = typeof m === 'function' ? m(i, j) : m;
        [[i+1,j],[i,j],[i,j+1],[i+1,j],[i,j+1],[i+1,j+1]].forEach(function (k) { var n = P(k[0], k[1]); self.vert([x+n[0]*r, y+n[1]*r*sy, z+n[2]*r], [n[0], n[1]/sy, n[2]], c, mm); });
      }
      return this;
    },
    ring: function (x, y, z, R, r, seg, col, m, tilt) { // torus
      col = lin(col); this.push([x,y,z], tilt || Q.id); var k = 8;
      for (var i = 0; i < seg; i++) for (var j = 0; j < k; j++) {
        var self = this;
        [[i,j],[i,j+1],[i+1,j+1],[i,j],[i+1,j+1],[i+1,j]].forEach(function (g) {
          var a = g[0]/seg*6.28319, b = g[1]/k*6.28319, n = [Math.cos(b)*Math.cos(a), Math.sin(b), Math.cos(b)*Math.sin(a)];
          self.vert([(R + r*Math.cos(b))*Math.cos(a), r*Math.sin(b), (R + r*Math.cos(b))*Math.sin(a)], n, col, m);
        });
      }
      this.pop(); return this;
    }
  };

  // ---------- shaders ----------
  var VS = '#version 300 es\nlayout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec4 c;uniform mat4 uVP,uM,uSh;out vec3 vN,vW;out vec4 vC;out vec3 vS;' +
    'void main(){vec4 w=uM*vec4(p,1.);vW=w.xyz;vN=mat3(uM)*n;vC=c;vec4 s=uSh*(w+vec4(normalize(vN)*.05,0.));vS=s.xyz*.5+.5;gl_Position=uVP*w;}';
  var FS = '#version 300 es\nprecision highp float;precision highp sampler2DShadow;in vec3 vN,vW;in vec4 vC;in vec3 vS;out vec4 o;' +
    'uniform vec3 uL,uSun,uSky,uGnd,uFog,uEye,uTint,uGlow;uniform float uNight,uAlpha,uSoft,uFres,uFlat;uniform sampler2DShadow uShT;' +
    'float sh(){if(vS.x<0.||vS.x>1.||vS.y<0.||vS.y>1.||vS.z>1.)return 1.;float s=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uShT,vec3(vS.xy+vec2(i,j)*.00065,vS.z-.0012));return s/9.;}' +
    'vec3 tone(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}' +
    'void main(){vec3 N=normalize(vN),W=normalize(uEye-vW);if(uFres>0.&&dot(N,W)<0.)N=-N;vec3 b=vC.rgb;float m=vC.a;if(m>.5&&m<1.5)b*=uTint;' +
    'float d=dot(N,uL),nl=mix(max(d,0.),d*.5+.5,uSoft);float s=mix(sh(),1.,uSoft*.6);' +
    'vec3 c=b*(mix(uGnd,uSky,N.y*.5+.5)+uSun*nl*s);float rim=pow(1.-max(dot(N,W),0.),3.);c+=uSky*b*rim*.55;' +
    'if(m>1.5&&m<2.5)c=mix(c,vec3(1.5,.82,.3),uNight);if(m>2.5)c=b*(1.15+uNight*.7);c+=uGlow*(.35+.65*rim);' +
    'float a=uAlpha;if(uFres>0.)a*=mix(.12,1.,pow(1.-abs(dot(N,W)),uFres));' +
    'float dist=length(uEye-vW);float f=clamp((dist-34.)/70.,0.,.92);f=max(f,smoothstep(-3.,-15.,vW.y)*.9*(1.-uSoft*.55));c=mix(c,uFog,f);' +
    'c=uFlat>0.?b:tone(c*.70);o=vec4(pow(c,vec3(1./2.2)),a);}';
  var DVS = '#version 300 es\nlayout(location=0)in vec3 p;uniform mat4 uVP,uM;void main(){gl_Position=uVP*uM*vec4(p,1.);}';
  var DFS = '#version 300 es\nprecision mediump float;void main(){}';
  var SVS = '#version 300 es\nout vec2 u;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);u=p*2.-1.;gl_Position=vec4(u,.99999,1.);}';
  var SFS = '#version 300 es\nprecision highp float;in vec2 u;out vec4 o;uniform mat4 uInv;uniform vec3 uTop,uHor,uDeep,uSunD,uSunC;uniform float uNight,uT;' +
    'float h(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}' +
    'vec3 tone(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}' +
    'void main(){vec4 a=uInv*vec4(u,-1.,1.),b=uInv*vec4(u,1.,1.);vec3 d=normalize(b.xyz/b.w-a.xyz/a.w);float y=d.y;' +
    'vec3 c=y>0.?mix(uHor,uTop,pow(clamp(y*1.7,0.,1.),.62)):mix(uHor,uDeep,pow(clamp(-y*1.5,0.,1.),.55));' +
    'vec3 sd=normalize(uSunD);float k=dot(d,sd);vec3 rt=normalize(cross(vec3(0,1,0),sd)),up=cross(sd,rt);float an=atan(dot(d,up),dot(d,rt));' +
    'float ray=smoothstep(-.12,.12,sin(an*14.+uT*.05));c+=uSunC*ray*.10*smoothstep(.3,.98,k)*(1.-uNight);' +     // poster-style sun rays
    'c+=uSunC*(pow(max(k,0.),18.)*.35);c=mix(c,uSunC*1.6,smoothstep(.9945,.9955,k)*step(-.02,y));' +
    'if(uNight>0.&&y>0.){vec3 g=floor(d*420.);float s=step(.9985,h(g));c+=s*smoothstep(.5,1.,uNight)*(.6+.4*sin(uT*2.+h(g+7.)*40.));}' +
    'o=vec4(pow(tone(c),vec3(1./2.2)),1.);}';

  function Renderer(canvas) {
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('This browser cannot draw 3D (WebGL2 is off).');
    this.gl = gl; this.canvas = canvas;
    function prog(v, f) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
      return { p: p, u: u };
    }
    this.main = prog(VS, FS); this.depth = prog(DVS, DFS); this.sky = prog(SVS, SFS);
    this.size = 2048;
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.size, this.size);
    [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.empty = gl.createVertexArray();
  }
  Renderer.prototype = {
    upload: function (mesh) {
      var gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), a = new Float32Array(mesh.v);
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
      gl.bindVertexArray(null); return { vao: vao, n: a.length / 10 };
    },
    // items: [{ mesh, m, tint, glow, alpha, soft, fres, cast }]   env: colours, light, camera
    render: function (items, env, cam) {
      var gl = this.gl, W = this.canvas.width, H = this.canvas.height, L = V.norm(env.light), i, it;
      var sv = M.mul(M.ortho(19, 1, 80), M.look(V.mul(L, 40), [0, 0, 0], [0, 1, 0.01]));
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.size, this.size); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p); gl.uniformMatrix4fv(this.depth.u.uVP, false, sv);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
      for (i = 0; i < items.length; i++) { it = items[i]; if (it.cast === false || it.alpha < 1) continue; gl.uniformMatrix4fv(this.depth.u.uM, false, it.m); gl.bindVertexArray(it.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.n); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // sky
      var s = this.sky.u; gl.useProgram(this.sky.p); gl.depthMask(false); gl.bindVertexArray(this.empty);
      gl.uniformMatrix4fv(s.uInv, false, M.inv(cam.vp)); gl.uniform3fv(s.uTop, env.top); gl.uniform3fv(s.uHor, env.hor); gl.uniform3fv(s.uDeep, env.deep);
      gl.uniform3fv(s.uSunD, env.sunDir); gl.uniform3fv(s.uSunC, env.sunCol); gl.uniform1f(s.uNight, env.night); gl.uniform1f(s.uT, env.time);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
      // solids, then see-through things
      var u = this.main.u; gl.useProgram(this.main.p);
      gl.uniformMatrix4fv(u.uVP, false, cam.vp); gl.uniformMatrix4fv(u.uSh, false, sv); gl.uniform3fv(u.uL, L); gl.uniform3fv(u.uSun, env.sun); gl.uniform3fv(u.uSky, env.amb);
      gl.uniform3fv(u.uGnd, env.gnd); gl.uniform3fv(u.uFog, env.fog); gl.uniform3fv(u.uEye, cam.eye); gl.uniform1f(u.uNight, env.night);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(u.uShT, 0);
      for (var pass = 0; pass < 2; pass++) {
        if (pass) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
        for (i = 0; i < items.length; i++) {
          it = items[i]; var clear = it.alpha < 1 || it.fres > 0; if (clear !== !!pass) continue;
          gl.uniformMatrix4fv(u.uM, false, it.m); gl.uniform3fv(u.uTint, it.tint || [1, 1, 1]); gl.uniform3fv(u.uGlow, it.glow || [0, 0, 0]);
          gl.uniform1f(u.uAlpha, it.alpha === undefined ? 1 : it.alpha); gl.uniform1f(u.uSoft, it.soft || 0); gl.uniform1f(u.uFres, it.fres || 0); gl.uniform1f(u.uFlat, it.flat ? 1 : 0);
          gl.bindVertexArray(it.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.n);
        }
      }
      gl.depthMask(true); gl.bindVertexArray(null);
    }
  };

  root.GL = { M: M, V: V, Q: Q, Mesh: Mesh, Renderer: Renderer, lin: lin };
})(typeof globalThis !== 'undefined' ? globalThis : this);
