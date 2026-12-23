/* Renderer: sky, Earth, instanced models, sprites, GPU particles, bloom and the final grade.
   Everything is "immediate mode": the game pushes models and sprites each frame, then calls R.render(). */
const R = (() => {
  const MAX_PARTICLES = 24000, MAX_SPRITES = 4000, MAX_WAVES = 6, MAX_FIRES = 10;
  const EARTH_R = 200, EARTH_C = new THREE.Vector3(0, -226, -118);
  let renderer, scene, camera, sceneRT, bloom = [], quad, fsScene, fsCam;
  let W = 1, H = 1, scale = 1, time = 0;
  const mats = {}, models = {}, waves = [], fires = [];

  const NOISE = `
    float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
    float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fbm(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<9;i++){if(i>=n)break;s+=a*vn(p);p=p*2.03+vec3(17.1,9.2,5.7);a*=.5;}return s;}`;
  // Equirectangular mapping whose poles sit on ±x, which the camera never looks at.
  const EQUI = `
    vec2 d2uv(vec3 d){return vec2(atan(d.y,-d.z)/6.2831853+.5,asin(clamp(d.x,-1.,1.))/3.14159265+.5);}
    vec3 uv2d(vec2 u){float a=(u.x-.5)*6.2831853,b=(u.y-.5)*3.14159265;return vec3(sin(b),cos(b)*sin(a),-cos(b)*cos(a));}`;
  const FSV = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

  // Each sector has its own light: a, b, c colour the nebula; rim and air colour ships and atmosphere.
  // feat is the landmark in the sky: 1 moon, 2 ringed giant, 3 sun, 4 black hole, 5 machine world, 6 aurora.
  const SECTORS = [
    { a: [.010, .035, .060], b: [.05, .30, .38], c: [1.0, .42, .20], air: [.25, .62, 1.0], sun: [1.0, .80, .60], feat: 0 },
    { a: [.022, .022, .030], b: [.17, .16, .19], c: [.95, .62, .36], air: [.55, .68, .90], sun: [1.0, .90, .76], feat: 1 },
    { a: [.014, .012, .060], b: [.05, .36, .30], c: [.55, .30, .95], air: [.25, 1.0, .68], sun: [.75, .90, 1.0], feat: 6 },
    { a: [.008, .035, .070], b: [.06, .22, .38], c: [.50, .62, .75], air: [.45, .88, 1.0], sun: [.88, .95, 1.0], feat: 2 },
    { a: [.070, .012, .010], b: [.52, .11, .04], c: [1.0, .68, .22], air: [1.0, .50, .24], sun: [1.0, .60, .30], feat: 3 },
    { a: [.030, .024, .010], b: [.26, .20, .06], c: [1.0, .55, .14], air: [1.0, .74, .30], sun: [1.0, .80, .48], feat: 0 },
    { a: [.012, .010, .030], b: [.16, .12, .42], c: [.95, .82, 1.0], air: [.68, .60, 1.0], sun: [1.0, .92, .85], feat: 4 },
    { a: [.040, .004, .012], b: [.36, .03, .08], c: [1.0, .24, .16], air: [1.0, .26, .24], sun: [1.0, .62, .55], feat: 5 },
  ];
  let secA = 0, secB = 0, secMix = 1, mixRate = .45;
  const skies = [];
  const pal = { air: new THREE.Color(), sun: new THREE.Color(), hole: 0 };

  const sm = (o) => new THREE.ShaderMaterial(Object.assign({ depthTest: false, depthWrite: false }, o));
  function pass(mat, target, additive) {
    quad.material = mat; renderer.setRenderTarget(target);
    renderer.autoClear = !additive; renderer.render(fsScene, fsCam); renderer.autoClear = true;
  }
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, Object.assign({
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }, o));

  function bakeSky(i) {
    if (skies[i]) return skies[i];
    const s = SECTORS[i], big = Math.min(renderer.capabilities.maxTextureSize, innerWidth < 800 ? 2048 : 4096);
    const t = rt(big, big / 2, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping });
    const m = sm({ vertexShader: FSV, uniforms: { a: { value: s.a }, b: { value: s.b }, c: { value: s.c }, seed: { value: i * 11.3 + 2 } },
      fragmentShader: NOISE + EQUI + `varying vec2 vUv;uniform vec3 a,b,c;uniform float seed;
      void main(){vec3 d=uv2d(vUv),p=d*2.1+seed;
        vec3 q=vec3(fbm(p,6),fbm(p+5.2,6),fbm(p+9.7,6));
        float n=fbm(p+q*2.3,8), r=1.-abs(2.*fbm(p*1.7+q*1.6+3.,8)-1.);
        float cloud=smoothstep(.36,.80,n), vein=pow(r,7.);
        vec3 col=a*(.5+n)+b*cloud*cloud*1.05+c*pow(cloud,3.)*vein*1.25+c*pow(smoothstep(.55,.9,n),3.)*.5;
        col*=.30+.9*smoothstep(.25,.7,fbm(p*.8+20.,5));
        float st=0.;for(int k=0;k<3;k++){vec3 g=d*(210.+130.*float(k));vec3 id=floor(g);float h=h31(id+float(k)*7.);
          vec3 o=fract(g)-.5;st+=step(.991,h)*smoothstep(.34,.0,length(o))*(.15+h31(id+3.)*.8);}
        col+=st*mix(vec3(.7,.85,1.),vec3(1.,.85,.7),h31(floor(d*120.)))*.55;
        gl_FragColor=vec4(sqrt(clamp(col,0.,1.)),1.);}` });
    pass(m, t); m.dispose();
    return skies[i] = t;
  }

  function initSky() {
    mats.sky = sm({ depthTest: true, uniforms: { amb: { value: 1 }, A: { value: null }, B: { value: null }, k: { value: 1 }, ipv: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() },
      t: { value: 0 }, hole: { value: 0 }, feat: { value: 0 }, fk: { value: 0 }, vibe: { value: 0 } },
      vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,.99999,1.);}`,
      fragmentShader: NOISE + EQUI + `varying vec2 v;uniform sampler2D A,B;uniform float k,t,hole,vibe,amb,feat,fk;uniform mat4 ipv;uniform vec3 cam;
      vec3 sky(vec3 d){vec2 u=d2uv(d);vec3 x=mix(texture2D(A,u).rgb,texture2D(B,u).rgb,k);return x*x*amb;}
      vec3 world(vec3 d,vec3 col){ // landmarks are drawn analytically around a fixed direction in the sky
        int F=int(feat+.5);vec3 c=F==1?vec3(-.30,.44,-1.):F==2?vec3(.31,.42,-1.):F==3?vec3(-.36,.66,-1.):vec3(0.,.44,-1.);
        float R=(F==1?.185:F==2?.125:F==3?.25:.21)*(.6+.4*fk);vec3 z=normalize(c),e1=normalize(cross(z,vec3(0.,1.,0.))),e2=cross(e1,z);float f=dot(d,z);if(f<.2)return col;
        vec2 q=vec2(dot(d,e1),dot(d,e2))/f/R;float r=length(q);vec3 n=vec3(q,sqrt(max(0.,1.-r*r)));float in1=smoothstep(1.,.985,r)*fk;vec3 L=normalize(vec3(.75,.35,.45));float l=max(dot(n,L),0.);vec3 s=vec3(0.);
        if(F==1){float h=fbm(n*3.1+4.,6),cr=0.;for(int i=0;i<3;i++){vec3 g=n*(3.+3.5*float(i))+7.;vec3 id=floor(g);vec3 o=fract(g)-.5;float cd=length(o)/(.22+.2*h31(id));cr+=(smoothstep(1.,.75,cd)*-.35+exp(-pow((cd-1.)*7.,2.))*.5)*step(.45,h31(id+2.));}
          s=vec3(.62,.60,.58)*(.35+h*.9+cr*.45)*(l*1.15+.03);}
        if(F==2){float b=fbm(vec3(q.x*.7,q.y*9.+fbm(vec3(q*2.,3.),3)*1.6,2.),5);s=mix(vec3(.20,.42,.62),vec3(.88,.84,.72),b)*(l*1.2+.04);
          vec2 p=mat2(.94,.34,-.34,.94)*q;float er=length(vec2(p.x,p.y*3.7));float bd=smoothstep(1.32,1.38,er)*smoothstep(2.35,2.28,er)*(.35+.9*vn(vec3(er*23.,1.,1.)))*(1.-.85*smoothstep(.02,.0,abs(er-1.92)));float vis=max(step(p.y,0.),smoothstep(.99,1.01,r));
          col=mix(col,s,in1);return mix(col,vec3(.78,.86,.92)*(.55+.45*smoothstep(-2.,2.,p.x)),clamp(bd*vis,0.,1.)*.85*fk);}
        if(F==3){float g=fbm(n*5.+vec3(0.,0.,t*.08),5),g2=fbm(n*11.-vec3(t*.12,0.,0.),4);s=mix(vec3(.55,.09,.01),vec3(1.0,.42,.09),smoothstep(.35,.75,g*.6+g2*.4))*(.30+.6*n.z);
          float an=atan(q.y,q.x);float ray=fbm(vec3(cos(an)*3.,sin(an)*3.,r*1.3-t*.10),5);col+=fk*vec3(.62,.17,.04)*(exp(-(r-1.)*3.2)*step(1.,r)*(.35+ray*.9));}
        if(F==5){float p=fbm(n*4.,5);vec3 g=n*7.;float ln=pow(1.-abs(2.*vn(g+p*2.)-1.),18.)+pow(1.-abs(2.*vn(g*2.3+9.)-1.),22.)*.7;float pulse=.6+.4*sin(t*1.3+p*18.);
          s=vec3(.05,.035,.045)*(l+.25)+ln*pulse*vec3(.85,.10,.05)+pow(1.-n.z,3.)*vec3(.7,.07,.05);col+=fk*vec3(.8,.07,.04)*exp(-(r-1.)*5.)*step(1.,r)*.5;}
        if(F==6){float x=q.x*1.3,y=q.y;for(int i=0;i<3;i++){float o=float(i);float ln=y+.9-o*.55+(fbm(vec3(x*.9+o*4.,t*.05,o),4)-.5)*2.2;float c2=smoothstep(0.,.05,ln)*exp(-ln*1.5);float st=.45+.75*vn(vec3(x*13.+ln*.6,t*.55,o));col+=fk*c2*st*mix(vec3(.05,.75,.42),vec3(.42,.16,.80),smoothstep(0.,1.6,ln))*.22;}return col;}
        return mix(col,s,in1);}
      void main(){vec4 w=ipv*vec4(v,1.,1.);vec3 d=normalize(w.xyz/w.w-cam);vec3 col;
        if(hole>.01){ // gravitational lens: bend the lookup direction, then add a tilted accretion disc
          vec3 hd=normalize(vec3(-.40,.50,-1.));vec3 e1=normalize(cross(hd,vec3(.25,1.,0.))),e2=cross(e1,hd);
          vec2 q=vec2(dot(d,e1),dot(d,e2))/max(dot(d,hd),.05);float r=length(q),rs=.030*hole;
          float bend=rs*rs*1.7/max(r*r,1e-4);vec3 dd=normalize(d-(e1*q.x+e2*q.y)*min(bend,3.));
          col=sky(dd)*smoothstep(rs*.96,rs*1.18,r);
          vec2 e=vec2(q.x,q.y*4.6);float er=length(e),an=atan(e.y,e.x);
          float sw=fbm(vec3(cos(an+t*.5-er*22.)*3.,sin(an+t*.5-er*22.)*3.,er*46.),4);
          float disc=smoothstep(rs*1.45,rs*1.9,er)*smoothstep(rs*4.8,rs*2.,er);float front=step(q.y,0.);
          float vis=max(front,smoothstep(rs,rs*1.1,r));
          col+=disc*vis*sw*sw*(1.+.8*q.x/max(er,.01))*vec3(3.4,1.8,.9);
          float ha=abs(r-rs*1.22)/rs;col+=exp(-ha*ha*46.)*vec3(1.3,.9,.65)*(.7+.6*fbm(vec3(q/rs*2.,t*.3),3));
        } else{col=sky(d);if(feat>.5&&fk>.01)col=world(d,col/amb)*mix(amb,1.,.35);}
        if(vibe>.01){float g=dot(col,vec3(.4));vec3 rb=.5+.5*cos(6.283*(d.x*.6+d.y*.5+t*.16)+vec3(0.,2.1,4.2));col=mix(col,(g+.035)*rb*2.1,vibe*.85);}
        gl_FragColor=vec4(col,1.);}` });
    const m = new THREE.Mesh(quad.geometry, mats.sky); m.frustumCulled = false; m.renderOrder = -10; scene.add(m);
  }

  function initEarth() {
    const map = rt(innerWidth < 800 ? 2048 : 4096, innerWidth < 800 ? 1024 : 2048, { wrapS: THREE.RepeatWrapping });
    const bake = sm({ vertexShader: FSV, fragmentShader: NOISE + EQUI + `varying vec2 vUv;void main(){vec3 d=uv2d(vUv),p=d*2.6+4.7;
      float land=fbm(p+fbm(p*1.3,4)*.9,9);vec3 c=d*3.4+vec3(9.);vec3 q=vec3(fbm(c,5),fbm(c+4.,5),fbm(c+8.,5));
      float cl=fbm(c*vec3(1.8,1.,1.)+q*2.4,8);float urban=fbm(d*11.+2.,5);float ridge=fbm(d*24.,5);
      gl_FragColor=vec4(land,cl,urban,ridge);}` });
    pass(bake, map); bake.dispose();
    const common = { map: { value: map.texture }, t: { value: 0 }, sunDir: { value: new THREE.Vector3(.86, -.02, -.50).normalize() }, air: { value: pal.air }, sun: { value: pal.sun },
      c: { value: EARTH_C }, rad: { value: EARTH_R }, cam: { value: new THREE.Vector3() }, fires: { value: Array.from({ length: MAX_FIRES }, () => new THREE.Vector4()) }, hurt: { value: 0 }, vibe: { value: 0 } };
    mats.earth = sm({ depthTest: true, depthWrite: true, uniforms: common,
      vertexShader: `varying vec3 n,w;void main(){n=normalize(position);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: NOISE + EQUI + `varying vec3 n,w;uniform sampler2D map;uniform vec3 sunDir,air,sun,cam;uniform float t,hurt,vibe;uniform vec4 fires[${MAX_FIRES}];
      void main(){vec3 N=normalize(n),V=normalize(cam-w);float a=t*.0045;vec3 o=N;
        o=vec3(N.x,N.y*cos(a)-N.z*sin(a),N.y*sin(a)+N.z*cos(a));
        vec4 m=texture2D(map,d2uv(o));float l=dot(N,sunDir),day=smoothstep(-.06,.34,l),dusk=exp(-pow(l*6.5,2.));
        float h=m.r,land=smoothstep(.492,.500,h);
        vec3 sea=mix(vec3(.008,.040,.085),vec3(.018,.12,.16),smoothstep(.38,.495,h));
        vec3 gr=mix(vec3(.055,.085,.045),vec3(.20,.16,.10),smoothstep(.50,.62,h+m.a*.1-.05));
        gr=mix(gr,vec3(.62,.66,.70),smoothstep(.66,.72,h+m.a*.12-.06));
        vec3 surf=mix(sea,gr,land);vec3 col=surf*sun*(day*2.3+.05)+surf*mix(air,vec3(.6,.75,1.),.5)*.42;
        vec3 H2=normalize(sunDir+V);col+=(1.-land)*sun*pow(max(dot(N,H2),0.),90.)*day*2.4;
        // city lights: dense cells near coasts, strung along noise ridges
        float night=1.-smoothstep(-.12,.16,l);vec3 g=o*430.;float cell=h31(floor(g)),dots=smoothstep(.55,.1,length(fract(g)-.5));
        float road=pow(1.-abs(2.*vn(o*58.)-1.),14.)+pow(1.-abs(2.*vn(o*41.+7.)-1.),14.);
        float city=smoothstep(.46,.64,m.b)*land;float coast=smoothstep(.57,.50,h);
        float li=city*(coast*1.1+.35)*(step(.74,cell)*dots*2.4+road*.5+smoothstep(.58,.70,m.b)*.35);
        col+=li*night*mix(vec3(1.,.48,.15),vec3(1.,.74,.42),cell)*1.75*(1.-.75*hurt);
        vec2 u2=d2uv(vec3(o.x,o.y*cos(a*.6)-o.z*sin(a*.6),o.y*sin(a*.6)+o.z*cos(a*.6)));
        float cl=smoothstep(.47,.74,texture2D(map,u2).g);
        col=mix(col,sun*(day*1.25)+air*.035+vec3(.9,.32,.10)*dusk*.55,cl*mix(.55,.85,day));
        for(int i=0;i<${MAX_FIRES};i++){float q=fires[i].w;if(q<=0.)continue;float dd=distance(N,fires[i].xyz);
          float e=exp(-dd*dd*900.)*1.6+exp(-dd*46.)*.55*(.6+.8*vn(o*150.+vec3(0.,0.,t*2.)));
          col+=q*e*vec3(3.6,.95,.18);col+=vec3(1.6,.4,.1)*q*exp(-pow((dd-(1.-q)*.22)*60.,2.))*q;}
        float f=pow(1.-max(dot(N,V),0.),3.2);col+=air*f*(day*1.9+.16+dusk*.7);
        if(vibe>.01)col=mix(col,(dot(col,vec3(.4))+.02)*(1.+cos(6.283*(o.x*1.2+o.y*2.+t*.3)+vec3(0.,2.1,4.2)))*1.6,vibe*.8);
        gl_FragColor=vec4(col,1.);}` });
    const e = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 128, 96), mats.earth); e.position.copy(EARTH_C); e.renderOrder = -8; scene.add(e);
    mats.air = sm({ depthTest: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, uniforms: common,
      vertexShader: `varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: `varying vec3 w;uniform vec3 cam,c,air,sunDir,sun;uniform float rad;
      void main(){vec3 d=normalize(w-cam),q=cam-c;vec3 cl=q-d*dot(q,d);float r=length(cl),h=max(r-rad,0.)/rad;
        float l=dot(cl/r,sunDir);float s=smoothstep(-.35,.55,l);
        vec3 col=air*(exp(-h*62.)*(.22+1.5*s)+exp(-h*17.)*(.03+.26*s))+sun*exp(-h*150.)*pow(s,3.)*2.6;
        gl_FragColor=vec4(col*smoothstep(.17,.10,h),1.);}` });
    const at = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.18, 96, 64), mats.air); at.position.copy(EARTH_C); at.renderOrder = -7; scene.add(at);
  }

  function initStars() {
    const n = 1300, g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    for (let i = 0; i < n; i++) s.set([(Math.random() - .5) * 340, Math.random() * 300, -12 - Math.random() * 105, Math.random()], i * 4);
    g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    mats.stars = sm({ depthTest: true, transparent: true, blending: THREE.AdditiveBlending, uniforms: { off: { value: 0 }, warp: { value: 0 }, air: { value: pal.air } },
      vertexShader: `attribute vec4 s;uniform float off,warp;varying float a;varying vec2 q;void main(){
        float near=1.-(-s.z-12.)/105.;float y=mod(s.y-off*(.35+near*1.6),300.)-150.;float len=.16+warp*(14.+34.*near);
        float w=.045+.07*near+warp*.05;vec3 p=vec3(s.x+position.x*w,y+position.y*len,s.z);q=vec2(position.x,position.y);
        a=(.25+.75*s.w)*(.5+near);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying float a;varying vec2 q;uniform float warp;uniform vec3 air;void main(){float e=(1.-abs(q.x))*mix(1.,1.-q.y,step(.02,warp));gl_FragColor=vec4(mix(vec3(1.),air*1.6,.35+warp*.4)*a*e*(1.+warp),1.);}` });
    const m = new THREE.Mesh(g, mats.stars); m.frustumCulled = false; m.renderOrder = -6; scene.add(m);
  }

  /* ---- instanced models ---- */
  function initModels(defs) {
    mats.model = new THREE.ShaderMaterial({ uniforms: { cam: { value: new THREE.Vector3() }, air: { value: pal.air }, sun: { value: pal.sun }, t: { value: 0 }, sky: { value: null }, vibe: { value: 0 } },
      vertexShader: `attribute vec4 acol;attribute vec4 iFx;varying vec4 c,fx;varying vec3 n,w,l;void main(){c=acol;fx=iFx;l=position;
        mat3 m=mat3(instanceMatrix);n=normalize(m*normal);vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: NOISE + EQUI + `varying vec4 c,fx;varying vec3 n,w,l;uniform vec3 cam,air,sun;uniform sampler2D sky;uniform float t,vibe;
      void main(){ // fx: flash, glow boost, dissolve 0..1, hologram
        if(fx.z>.001){float k=vn(l*3.2);if(k<fx.z)discard;if(k<fx.z+.07){gl_FragColor=vec4(vec3(4.,1.3,.3),1.);return;}}
        if(fx.w>.01&&fract(gl_FragCoord.y*.25+t*3.)<fx.w*.45)discard;
        vec3 N=normalize(n),V=normalize(cam-w);if(dot(N,V)<0.)N=-N;
        vec3 L=normalize(vec3(.62,.42,.66)),L2=normalize(vec3(-.5,-.85,.25));
        float d=max(dot(N,L),0.),b=max(dot(N,L2),0.),f=pow(1.-max(dot(N,V),0.),3.);
        vec3 rf=reflect(-V,N);vec3 en=texture2D(sky,d2uv(rf)).rgb;en*=en;
        float sp=pow(max(dot(N,normalize(L+V)),0.),46.);
        vec3 col=c.rgb*(d*sun*.92+b*air*.5+.05)+(sp*sun*.8+en*(.4+1.3*f))*(.12+c.rgb*1.2)+f*air*(.14+c.rgb*.65);
        vec3 gl=c.rgb;if(vibe>.01)gl=mix(gl,.5+.5*cos(6.283*(t*.7+w.x*.02)+vec3(0.,2.1,4.2)),vibe*.7);
        col=mix(col,gl*(2.4+fx.y*3.),c.a);col=mix(col,vec3(2.4),fx.x*.8);
        gl_FragColor=vec4(col,1.);}` });
    for (const k in defs) {
      const [geo, cap] = defs[k], mesh = new THREE.InstancedMesh(geo, mats.model, cap);
      const fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); fx.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iFx', fx); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0;
      models[k] = { mesh, fx, cap, n: 0 }; scene.add(mesh);
    }
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function model(k, x, y, z, rx, ry, rz, s, flash = 0, glow = 0, dissolve = 0, holo = 0) {
    const m = models[k]; if (m.n >= m.cap) return;
    _e.set(rx, ry, rz, 'ZXY'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(s, s, s); _m.compose(_p, _q, _s);
    _m.toArray(m.mesh.instanceMatrix.array, m.n * 16); const a = m.fx.array, i = m.n * 4;
    a[i] = flash; a[i + 1] = glow; a[i + 2] = dissolve; a[i + 3] = holo; m.n++;
  }

  /* ---- sprites: bullets, beams, rings, glows, pickups ---- */
  const KIND = { glow: 0, orb: 1, bolt: 2, ring: 3, beam: 4, hex: 5, flame: 6, shard: 7, tele: 8, lock: 9, icon: 10, hole: 11 };
  let sp, spN = 0;
  function initSprites(iconCanvas) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPRITES * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    sp = { a: mk('sa'), b: mk('sb'), c: mk('sc'), g };
    const icons = new THREE.CanvasTexture(iconCanvas);
    mats.sprite = sm({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: 0 }, icons: { value: icons } },
      vertexShader: `attribute vec4 sa,sb,sc;varying vec2 q,sz;varying vec4 c;varying float k,u;void main(){float s=sin(sa.w),o=cos(sa.w);vec2 p=position.xy*sb.xy;
        q=position.xy;sz=sb.xy;c=sc;k=sb.z;u=sb.w;gl_Position=projectionMatrix*viewMatrix*vec4(sa.xyz+vec3(p.x*o-p.y*s,p.x*s+p.y*o,0.),1.);}`,
      fragmentShader: NOISE + `varying vec2 q,sz;varying vec4 c;varying float k,u;uniform float t;uniform sampler2D icons;
      float hexd(vec2 p){p=abs(p);return max(p.x*.866+p.y*.5,p.y);}
      void main(){vec3 o=vec3(0.);float a=0.,r=length(q);int K=int(k+.5);
        if(K==0){float g=max(0.,1.-r);o=c.rgb*g*g*g;}
        else if(K==1||K==2){ // capsule: white-hot core, coloured rim, dark halo so shots stay readable over anything
          vec2 p=q*sz;float m=min(sz.x,sz.y);p.y-=clamp(p.y,-(sz.y-m),sz.y-m);p.x-=clamp(p.x,-(sz.x-m),sz.x-m);float d=length(p)/m;
          if(K==1){float core=smoothstep(.36,.24,d),rim=smoothstep(.74,.60,d);a=smoothstep(.96,.72,d)*.9;o=mix(c.rgb*1.7*rim,vec3(2.1),core)+c.rgb*pow(max(0.,1.-d),2.)*.5;}
          else{o=c.rgb*pow(max(0.,1.-d),2.)*1.6+vec3(1.6)*smoothstep(.42,.12,d);}}
        else if(K==3){float d=abs(r-(1.-u))/u;o=c.rgb*pow(max(0.,1.-d),2.5);}
        else if(K==4){float n=vn(vec3(q.x*2.,q.y*sz.y*.35-t*26.,t*9.));float x=abs(q.x)*(1.+.35*n);o=c.rgb*pow(max(0.,1.-x),2.2)*2.+vec3(2.6)*smoothstep(.36,.10,x);a=smoothstep(.6,.1,x)*.6;}
        else if(K==5){vec2 p=q*5.;p.x*=1.1547;vec2 h=vec2(p.x,p.y+.5*mod(floor(p.x),2.));vec2 f=abs(fract(h)-.5);float e=smoothstep(.36,.5,max(f.x,f.y));
          float ed=smoothstep(.55,.98,r)*smoothstep(1.,.96,r);o=c.rgb*(ed*1.5+e*ed*1.3+e*.10*step(r,1.)+u*step(r,1.)*(.25+e));}
        else if(K==6){float y=q.y*.5+.5;float n=vn(vec3(q.x*3.,q.y*4.+t*22.,t*11.));float w=y*(.55+.45*y);float x=abs(q.x)/max(w,.02);
          float i=max(0.,1.-x)*smoothstep(0.,.5,y+n*.3-.2);o=c.rgb*i*2.+vec3(1.5)*pow(i,4.)*y;}
        else if(K==7){float d=abs(q.x)*1.5+abs(q.y);o=c.rgb*(smoothstep(1.,.6,d)*1.4+pow(max(0.,1.-r),2.)*.4)+vec3(1.)*smoothstep(.4,.2,d);}
        else if(K==8){float x=abs(q.x);o=c.rgb*(smoothstep(1.,.0,x)*.35+smoothstep(.22,.0,x))*(.55+.45*step(.5,fract(q.y*sz.y*.4-t*4.)));}
        else if(K==9){vec2 p=abs(q);float m=max(p.x,p.y);o=c.rgb*smoothstep(.80,.86,m)*step(m,.98)*step(.55,min(p.x,p.y));}
        else if(K==11){float sw=vn(vec3(atan(q.y,q.x)*2.+t*3.+r*9.,r*7.,t));a=smoothstep(.44,.40,r);o=c.rgb*(exp(-pow((r-.47)*17.,2.))*2.6+max(0.,1.-r)*sw*step(.44,r)*1.1)*(1.-a);}
        else{float d=hexd(q);float g=texture2D(icons,vec2((clamp(q.x*.72,-.5,.5)+.5+u)/8.,clamp(q.y*.72+.5,0.,1.))).r;
          a=smoothstep(.88,.84,d)*.86;o=c.rgb*(smoothstep(.70,.80,d)*smoothstep(.90,.84,d)*2.2+.16*a+pow(max(0.,1.-r),1.5)*.3)+vec3(1.7)*g*step(d,.8);}
        gl_FragColor=vec4(o*c.a,a*c.a);}` });
    const m = new THREE.Mesh(g, mats.sprite); m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
  }
  function sprite(kind, x, y, w, h, rot, col, alpha = 1, u = 0, z = 0) {
    if (spN >= MAX_SPRITES) return; const i = spN++ * 4;
    sp.a.array[i] = x; sp.a.array[i + 1] = y; sp.a.array[i + 2] = z; sp.a.array[i + 3] = rot;
    sp.b.array[i] = w; sp.b.array[i + 1] = h; sp.b.array[i + 2] = KIND[kind]; sp.b.array[i + 3] = u;
    sp.c.array[i] = col[0]; sp.c.array[i + 1] = col[1]; sp.c.array[i + 2] = col[2]; sp.c.array[i + 3] = alpha;
  }
  const line = (kind, x1, y1, x2, y2, w, col, alpha = 1, u = 0, z = 0) => {
    const dx = x2 - x1, dy = y2 - y1; sprite(kind, (x1 + x2) / 2, (y1 + y2) / 2, w, Math.hypot(dx, dy) / 2, Math.atan2(-dx, dy), col, alpha, u, z); };

  /* ---- particles: the CPU writes each one once, the vertex shader flies it ---- */
  let pt, pHead = 0, pLo = 0, pCount = 0;
  function initParticles() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    pt = { a: mk('pa'), b: mk('pb'), c: mk('pc'), d: mk('pd') }; pt.a.array.fill(-1e6);
    mats.part = sm({ transparent: true, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: `attribute vec4 pa,pb,pc,pd;uniform float t;varying vec4 c;varying vec2 q;varying float st;
      void main(){float age=t-pa.w,life=pb.w;if(age<0.||age>life||life<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
        float k=max(pd.x,.001),e=exp(-k*age);vec3 p=pa.xyz+pb.xyz*(1.-e)/k;vec3 v=pb.xyz*e;float f=age/life;
        vec4 vp=viewMatrix*vec4(p,1.);vec2 vv=(viewMatrix*vec4(v,0.)).xy;float sp=length(vv);vec2 d=sp>.001?vv/sp:vec2(0.,1.);
        float s=pc.w*mix(1.-f*.75,1.+f*pd.z,step(.001,pd.z));float len=s+sp*pd.y;st=len/s;q=position.xy;
        vp.xy+=d*position.y*len+vec2(-d.y,d.x)*position.x*s;c=vec4(pc.rgb,(1.-f)*(1.-f*f));gl_Position=projectionMatrix*vp;}`,
      fragmentShader: `varying vec4 c;varying vec2 q;varying float st;void main(){float r=length(q);float g=max(0.,1.-r);gl_FragColor=vec4((c.rgb*g*g*1.7+vec3(.8)*pow(g,6.)*step(1.2,st))*c.a,1.);}` });
    g.instanceCount = MAX_PARTICLES; const m = new THREE.Mesh(g, mats.part); m.frustumCulled = false; m.renderOrder = 4; scene.add(m);
  }
  function particle(x, y, z, vx, vy, vz, life, size, col, bright = 1, drag = 2, stretch = .03, grow = 0) {
    const i = pHead * 4, A = pt.a.array, B = pt.b.array, C = pt.c.array, D = pt.d.array;
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = time; B[i] = vx; B[i + 1] = vy; B[i + 2] = vz; B[i + 3] = life;
    C[i] = col[0] * bright; C[i + 1] = col[1] * bright; C[i + 2] = col[2] * bright; C[i + 3] = size; D[i] = drag; D[i + 1] = stretch; D[i + 2] = grow;
    pHead = (pHead + 1) % MAX_PARTICLES; pCount++;
  }
  function flushParticles() {
    if (!pCount) return; const n = Math.min(pCount, MAX_PARTICLES), end = pLo + n;
    for (const k in pt) { const a = pt[k]; a.clearUpdateRanges();
      if (end <= MAX_PARTICLES) a.addUpdateRange(pLo * 4, n * 4);
      else { a.addUpdateRange(pLo * 4, (MAX_PARTICLES - pLo) * 4); a.addUpdateRange(0, (end - MAX_PARTICLES) * 4); }
      a.needsUpdate = true; }
    pLo = pHead; pCount = 0;
  }

  /* ---- bloom and final grade ---- */
  function initPost() {
    mats.down = sm({ vertexShader: FSV, uniforms: { s: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, fragmentShader: `varying vec2 vUv;uniform sampler2D s;uniform vec2 px;uniform float first;
      vec3 T(float x,float y){return min(texture2D(s,vUv+vec2(x,y)*px).rgb,vec3(24.));}
      void main(){vec3 e=T(0.,0.);vec3 r=e*.125+(T(-2.,2.)+T(2.,2.)+T(-2.,-2.)+T(2.,-2.))*.03125+(T(0.,2.)+T(-2.,0.)+T(2.,0.)+T(0.,-2.))*.0625+(T(-1.,1.)+T(1.,1.)+T(-1.,-1.)+T(1.,-1.))*.125;
        if(first>.5){float l=max(r.r,max(r.g,r.b));r*=smoothstep(.55,1.6,l);}gl_FragColor=vec4(r,1.);}` });
    mats.up = sm({ vertexShader: FSV, blending: THREE.AdditiveBlending, transparent: true, uniforms: { s: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, fragmentShader: `varying vec2 vUv;uniform sampler2D s;uniform vec2 px;uniform float k;
      vec3 T(float x,float y){return texture2D(s,vUv+vec2(x,y)*px).rgb;}
      void main(){vec3 r=T(0.,0.)*4.+(T(-1.,0.)+T(1.,0.)+T(0.,1.)+T(0.,-1.))*2.+T(-1.,1.)+T(1.,1.)+T(-1.,-1.)+T(1.,-1.);gl_FragColor=vec4(r/16.*k,1.);}` });
    mats.final = sm({ vertexShader: FSV, uniforms: { s: { value: null }, b: { value: null }, asp: { value: 1 }, t: { value: 0 }, waves: { value: Array.from({ length: MAX_WAVES }, () => new THREE.Vector4()) },
        aberr: { value: 0 }, hit: { value: 0 }, flash: { value: 0 }, slow: { value: 0 }, vibe: { value: 0 }, dim: { value: 0 } },
      fragmentShader: NOISE + `varying vec2 vUv;uniform sampler2D s,b;uniform float asp,t,aberr,hit,flash,slow,vibe,dim;uniform vec4 waves[${MAX_WAVES}];
      void main(){vec2 u=vUv,c=u-.5;
        if(hit>.01){float bl=floor(u.y*38.);float g=h31(vec3(bl,floor(t*24.),1.));u.x+=step(1.-hit*.35,g)*(g-.8)*.12*hit;}
        for(int i=0;i<${MAX_WAVES};i++){vec4 w=waves[i];if(w.w==0.)continue;vec2 d=(vUv-w.xy)*vec2(asp,1.);float r=length(d);float x=(r-w.z)/(.03+w.z*.16);u-=d/max(r,.001)/vec2(asp,1.)*exp(-x*x)*w.w;}
        float ca=(aberr+hit*.007+slow*.0012)*(.3+dot(c,c)*3.);vec3 col;
        col.r=texture2D(s,u+c*ca).r;col.g=texture2D(s,u).g;col.b=texture2D(s,u-c*ca).b;
        vec3 bl=vec3(texture2D(b,u+c*ca*2.).r,texture2D(b,u).g,texture2D(b,u-c*ca*2.).b);col+=bl*.13;
        if(slow>.01){float g=dot(col,vec3(.3,.6,.1));col=mix(col,vec3(g)*vec3(.72,1.02,1.22)+col*.25,slow*.62);}
        col*=1.-dim*.72;col+=flash*vec3(1.,.96,.9);
        col*=1.-dot(c,c)*(.75+slow*.7);col+=hit*vec3(.9,.10,.03)*smoothstep(.14,.62,dot(c,c))*.8;
        col*=1.08;col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
        col=pow(clamp(col,0.,1.),vec3(1./2.2));col+=(h31(vec3(gl_FragCoord.xy,fract(t)*61.))-.5)*.022;
        gl_FragColor=vec4(col,1.);}` });
  }

  function resize() {
    W = innerWidth; H = innerHeight; const dpr = Math.min(devicePixelRatio || 1, 2) * scale;
    renderer.setPixelRatio(1); renderer.setSize(Math.max(2, Math.round(W * dpr)), Math.max(2, Math.round(H * dpr)), false);
    const w = renderer.domElement.width, h = renderer.domElement.height;
    sceneRT?.dispose(); bloom.forEach((x) => x.dispose()); bloom = [];
    sceneRT = rt(w, h, { depthBuffer: true, samples: dpr >= 1.6 ? 2 : 4 });
    for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && a > 6 && b > 6; i++, a >>= 1, b >>= 1) bloom.push(rt(a, b));
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }

  function init(canvas, defs, icons) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = true;
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, 1, .5, 900);
    fsScene = new THREE.Scene(); fsCam = new THREE.Camera(); const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    quad = new THREE.Mesh(g); quad.frustumCulled = false; fsScene.add(quad);
    initSky(); initEarth(); initStars(); initModels(defs); initSprites(icons); initParticles(); initPost();
    resize(); setSector(0, true); addEventListener('resize', resize);
  }

  function setSector(i, now) { i %= SECTORS.length; if (i === secB && !now) return; secA = now ? i : secB; secB = i; secMix = now ? 1 : 0; bakeSky(secA); bakeSky(secB); skies.forEach((t, k) => { if (t && k !== secA && k !== secB) { t.dispose(); skies[k] = null; } }); }
  const _v = new THREE.Vector3();
  function shock(x, y, power = 1, speed = 40) { waves.push({ x, y, r: 0, p: power, v: speed, life: 0, max: .55 + power * .28 }); if (waves.length > MAX_WAVES) waves.shift(); }
  function burnEarth(x, big) { const n = new THREE.Vector3(x * 1.05, 0, 0); // nearest point on the visible limb
    n.y = Math.sqrt(EARTH_R * EARTH_R - n.x * n.x) * .93; n.z = 60 + Math.random() * 16; n.normalize(); fires.push({ n, q: 1, big }); if (fires.length > MAX_FIRES) fires.shift(); return n.multiplyScalar(EARTH_R).add(EARTH_C); }

  const env = { amb: 1, warp: 0, vibe: 0, slow: 0, hit: 0, flash: 0, aberr: .0025, hurt: 0, speed: 9, dim: 0 };
  let off = 0;
  function begin(gameDt) {
    time += gameDt; off += gameDt * env.speed * (1 + env.warp * 26);
    if (secMix < 1) secMix = Math.min(1, secMix + gameDt * mixRate);
    spN = 0; for (const k in models) models[k].n = 0;
    for (let i = waves.length; i--;) { const w = waves[i]; w.life += gameDt; w.r += w.v * gameDt; if (w.life > w.max) waves.splice(i, 1); }
    for (const f of fires) f.q = Math.max(.32, f.q - gameDt * .5);
  }
  function render(realTime) {
    const a = SECTORS[secA], b = SECTORS[secB], L = (p, q) => p + (q - p) * secMix;
    pal.air.setRGB(L(a.air[0], b.air[0]), L(a.air[1], b.air[1]), L(a.air[2], b.air[2])); pal.sun.setRGB(L(a.sun[0], b.sun[0]), L(a.sun[1], b.sun[1]), L(a.sun[2], b.sun[2]));
    camera.updateMatrixWorld(); const cam = camera.position;
    let u = mats.sky.uniforms; u.A.value = skies[secA].texture; u.B.value = skies[secB].texture; u.k.value = secMix; u.cam.value.copy(cam); u.t.value = realTime;
    u.ipv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); const ft = secMix < .5 ? a.feat : b.feat, fk = secA === secB ? 1 : Math.abs(secMix * 2 - 1); u.hole.value = ft === 4 ? fk : 0; u.feat.value = ft === 4 ? 0 : ft; u.fk.value = fk; u.vibe.value = env.vibe; u.amb.value = env.amb;
    u = mats.earth.uniforms; u.t.value = time; u.cam.value.copy(cam); u.hurt.value = env.hurt; u.vibe.value = env.vibe;
    for (let i = 0; i < MAX_FIRES; i++) { const f = fires[i]; if (f) u.fires.value[i].set(f.n.x, f.n.y, f.n.z, f.q * f.big); else u.fires.value[i].w = 0; }
    u = mats.stars.uniforms; u.off.value = off; u.warp.value = env.warp;
    u = mats.model.uniforms; u.cam.value.copy(cam); u.t.value = realTime; u.sky.value = skies[secB].texture; u.vibe.value = env.vibe;
    mats.sprite.uniforms.t.value = time; mats.part.uniforms.t.value = time;
    for (const k in models) { const m = models[k]; m.mesh.count = m.n; m.mesh.visible = m.n > 0; if (!m.n) continue;
      m.mesh.instanceMatrix.clearUpdateRanges(); m.mesh.instanceMatrix.addUpdateRange(0, m.n * 16); m.mesh.instanceMatrix.needsUpdate = true;
      m.fx.clearUpdateRanges(); m.fx.addUpdateRange(0, m.n * 4); m.fx.needsUpdate = true; }
    sp.g.instanceCount = spN; for (const k of 'abc') { sp[k].clearUpdateRanges(); sp[k].addUpdateRange(0, Math.max(1, spN) * 4); sp[k].needsUpdate = true; }
    flushParticles();

    renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
    let src = sceneRT;
    for (let i = 0; i < bloom.length; i++) { u = mats.down.uniforms; u.s.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; pass(mats.down, bloom[i]); src = bloom[i]; }
    for (let i = bloom.length - 1; i > 0; i--) { u = mats.up.uniforms; u.s.value = bloom[i].texture; u.px.value.set(1 / bloom[i].width, 1 / bloom[i].height); u.k.value = 1; pass(mats.up, bloom[i - 1], true); }
    u = mats.final.uniforms; u.s.value = sceneRT.texture; u.b.value = bloom[0].texture; u.asp.value = W / H; u.t.value = realTime;
    for (let i = 0; i < MAX_WAVES; i++) { const w = waves[i], o = u.waves.value[i]; if (!w) { o.w = 0; continue; }
      _v.set(w.x, w.y, 0).project(camera); const cx = _v.x * .5 + .5, cy = _v.y * .5 + .5; _v.set(w.x, w.y + w.r, 0).project(camera);
      o.set(cx, cy, Math.abs(_v.y * .5 + .5 - cy), .022 * w.p * (1 - w.life / w.max)); }
    for (const k of ['aberr', 'hit', 'flash', 'slow', 'vibe', 'dim']) u[k].value = env[k];
    pass(mats.final, null);
  }
  function toScreen(x, y, z = 0) { _v.set(x, y, z).project(camera); return [(_v.x * .5 + .5) * W, (.5 - _v.y * .5) * H]; }
  function toWorld(px, py) { _v.set(px / W * 2 - 1, 1 - py / H * 2, .5).unproject(camera).sub(camera.position); const t = -camera.position.z / _v.z; return [camera.position.x + _v.x * t, camera.position.y + _v.y * t]; }

  return { init, begin, render, model, sprite, line, particle, shock, burnEarth, set mixRate(v) { mixRate = v; }, clearFires: () => fires.length = 0, setSector, toScreen, toWorld, env, SECTORS, resize,
    get camera() { return camera; }, get now() { return time; }, get scale() { return scale; }, set scale(s) { scale = s; resize(); } };
})();
