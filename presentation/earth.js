'use strict';
// A continuous family of surfaces. k=1 is a sphere, k→0 a longitude/latitude plane.
// The same function is used by the land mesh, city vertices and anchor overlay.
window.createEarth=function(canvas){
 const {points,coast}=EARTH,rad=Math.PI/180;
 const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:true});
 function params({x,y,r,lon,tilt,flat,age,day}){
   const k=Math.max(.0005,1-flat),sx=(r+(604-r)*flat)/Math.sin(Math.min(Math.PI/2,Math.PI*k));
   const sy=(r+(302-r)*flat)/Math.sin(Math.PI/2*k);
   const a=tilt*rad*k*k;
   return [x,y,sx,sy,lon*rad,Math.sin(a),Math.cos(a),k,age,day];
 }
 if(!gl){
   const ctx=canvas.getContext('2d'),path=d3.geoPath(null,ctx);
   // Thin the same coastline to sub-pixel detail for software-only projectors.
   const rings=coast.map(poly=>poly.map(ring=>{
     const reduced=[ring[0]];
     for(const a of ring.slice(1,-1)){
       const b=reduced.at(-1);
       if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])>.21)reduced.push(a);
     }
     reduced.push(ring.at(-1));return reduced.length>=4?reduced:ring;
   }));
   const land={type:'MultiPolygon',coordinates:rings},grid=d3.geoGraticule().step([10,10])();
   return pose=>{
     const [x,y,sx,sy,lon,s,c,k,age,day]=params(pose);
     const pr=k===1?d3.geoOrthographic().rotate([-pose.lon,-pose.tilt]).scale(pose.r):
       d3.geoProjection((l,b)=>[sx*Math.cos(k*b)*Math.sin(k*l),sy*Math.sin(k*b)])
         .rotate([-pose.lon,0]).scale(1).clipAngle(k>.5?90/k:null);
     path.projection(pr.translate([x,y]).precision(.55));
     ctx.setTransform(canvas.width/1600,0,0,canvas.height/900,0,0);ctx.clearRect(0,0,1600,900);
     ctx.beginPath();path({type:'Sphere'});ctx.fillStyle=d3.interpolateRgb('#12355a','#eaf2fa')(day);ctx.fill();
     ctx.beginPath();path(land);ctx.fillStyle=d3.interpolateRgb('#4082a6','#bbcfe3')(day);ctx.fill('evenodd');
     ctx.strokeStyle='#8ebddc';ctx.lineWidth=.65;ctx.stroke();
     ctx.beginPath();path(grid);ctx.strokeStyle='rgba(151,190,221,.36)';ctx.stroke();
     if(k>.6){
       let shade=ctx.createRadialGradient(x-sx*.52,y-sy*.63,10,x,y,pose.r);
       shade.addColorStop(0,'#addfff50');shade.addColorStop(.95,'#021029b0');shade.addColorStop(1,'#90c9ff90');
       ctx.globalAlpha=(k-.6)*2.5;ctx.beginPath();path({type:'Sphere'});ctx.fillStyle=shade;ctx.fill();ctx.globalAlpha=1;
     }
     ctx.save();ctx.beginPath();path({type:'Sphere'});ctx.clip();
     for(const [L,B,i] of points){
       const [a,b]=pr([L,B]),lambda=Math.abs(((L-pose.lon)%360+540)%360-180)*rad;
       const z=Math.cos(k*B*rad)*Math.cos(k*lambda)*c+Math.sin(k*B*rad)*s;
       if(i>age||z<=0||day>.94)continue;
       ctx.fillStyle=day>.6?'#b14e21':'#ffdd94';ctx.beginPath();ctx.arc(a,b,2.3,0,7);ctx.fill();
     }
     ctx.restore();
   };
 }
 const vertex=`#version 300 es
 layout(location=0) in vec3 data;
 uniform vec4 box, rotation;
 uniform float age, resolution;
 uniform bool dots;
 out vec3 normal;
 out vec2 uv;
 out float appear;
 void main(){
   const float PI=3.141592654;
   float s=rotation.y,c=rotation.z,k=rotation.w;
   float lon=dots ? mod(data.x-rotation.x+PI,2.*PI)-PI : data.x;
   float L=lon*k,B=data.y*k;
   vec3 n=vec3(sin(L)*cos(B),sin(B),cos(L)*cos(B));
   normal=vec3(n.x,n.y*c-n.z*s,n.z*c+n.y*s);
   float h=n.z-1.+k*k;
   vec2 pos=box.xy+box.zw*vec2(n.x,-n.y*c+h*s);
   gl_Position=vec4(pos.x/800.-1.,1.-pos.y/450.,-.45*(normal.z+(dots?.002:0.)),1.);
   uv=vec2(.5+(lon+rotation.x)/(2.*PI),.5-data.y/PI);
   appear=smoothstep(0.,3.,age-data.z);
   gl_PointSize=resolution*(8.+10.*(1.-abs(2.*appear-1.)));
 }`;
 const frag=`#version 300 es
 precision highp float;
 uniform sampler2D atlas;
 uniform vec4 rotation;
 uniform float day;
 uniform bool dots;
 in vec2 uv;
 in vec3 normal;
 in float appear;
 out vec4 color;
 void main(){
   vec3 n=normalize(normal);
   if(dots){
     float d=length(gl_PointCoord-.5)*2.;
     float a=(1.-smoothstep(.38,.66,d))+.24*(1.-smoothstep(.45,1.,d));
     color=vec4(mix(vec3(1.,.86,.58),vec3(.79,.32,.12),day),a*appear*smoothstep(.01,.17,n.z)*(1.-smoothstep(.80,.99,day)));
     return;
   }
   float k=rotation.w;
   vec2 map=texture(atlas,uv).rg;
   vec2 gp=uv*vec2(36.,18.);
   vec2 g=abs(fract(gp+.5)-.5)/max(fwidth(gp),vec2(.00001));
   float grid=(1.-smoothstep(.04,.94,min(g.x,g.y)))*smoothstep(.02,.42,n.z);
   float key=clamp(dot(n,normalize(vec3(-.61,.67,.45)))*.7+.35,0.,1.);
   float rim=pow(1.-max(n.z,0.),4.);
   vec3 sea=mix(vec3(.012,.042,.104),vec3(.066,.227,.36),key);
   vec3 land=mix(vec3(.055,.125,.223),vec3(.38,.64,.75),key);
   vec3 px=mix(sea,land,map.x);
   px+=vec3(.17,.28,.34)*map.y*(.25+.75*key);
   px+=vec3(.25,.43,.52)*rim*(.18+key);
   px+=vec3(.19,.35,.46)*pow(1.-max(n.z,0.),32.);
   px+=grid*vec3(.09,.15,.19);
   vec3 paper=mix(vec3(.925,.95,.98),vec3(.74,.82,.90),map.x)-.12*map.y-.065*grid;
   color=vec4(mix(px,paper,day),1.);
 }`;
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,frag]]){
   const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader);
 }
 gl.linkProgram(program);gl.useProgram(program);
 const U=Object.fromEntries(['rotation','box','dots','age','resolution','day'].map(n=>[n,gl.getUniformLocation(program,n)]));
 // Rasterise the vector coastline at runtime. R is land coverage, G the coastline.
 const map=document.createElement('canvas');map.width=4096;map.height=2048;
 const ctx=map.getContext('2d',{alpha:false});ctx.fillStyle='#f00';ctx.strokeStyle='#ff0';ctx.lineWidth=2;
 for(const poly of coast){
   ctx.beginPath();
   for(const ring of poly){
     ring.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo']((x+180)*4096/360,(90-y)*2048/180));ctx.closePath();
   }
   ctx.fill('evenodd');ctx.stroke();
 }
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,map);gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const verts=[],indices=[];
 for(let y=0;y<=180;y++)for(let x=0;x<=360;x++){
   const i=y*361+x;verts.push((x-180)*rad,(90-y)*rad,0);
   if(x&&y)indices.push(i-362,i-361,i,i-362,i,i-1);
 }
 const start=verts.length/3;
 for(const [x,y,i] of points)verts.push(x*rad,y*rad,i);
 for(const [target,array] of [[gl.ARRAY_BUFFER,new Float32Array(verts)],[gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices)]]){
   gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,array,gl.STATIC_DRAW);
 }
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
 gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 gl.uniform1f(U.resolution,canvas.width/1600);
 return pose=>{
   const p=params(pose);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform4fv(U.box,p.slice(0,4));gl.uniform4fv(U.rotation,p.slice(4,8));
   gl.uniform1f(U.age,pose.age);gl.uniform1f(U.day,pose.day);
   gl.uniform1i(U.dots,0);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
   gl.uniform1i(U.dots,1);gl.drawArrays(gl.POINTS,start,points.length);
 };
};
