import * as THREE from 'three';

export const WIND_STRENGTH = 0.14;

export function createVegetationUniforms(sunDirection = new THREE.Vector3(-0.55, 0.22, -0.8)) {
  return {
    uTime: { value: 0 },
    uWindStrength: { value: WIND_STRENGTH },
    uSunDirection: { value: sunDirection.clone().normalize() },
  };
}

export function updateVegetationUniforms(uniforms, time, strength = 1) {
  uniforms.uTime.value = time;
  uniforms.uWindStrength.value = WIND_STRENGTH * THREE.MathUtils.clamp(strength, 0, 2);
}

export function vegetationProfile(name, geometry) {
  if (name !== 'GrassM') return { height: 0, base: 0, amount: 0.55, translucency: 0.24 };
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const base = geometry.boundingBox?.min.y ?? 0;
  const height = Math.max(0.001, (geometry.boundingBox?.max.y ?? base) - base);
  return { height, base, amount: 0.8, translucency: 0.24 };
}

/** Adds one shared, instance-phased wind field and cheap leaf transmission. */
export function enhanceVegetationMaterial(material, uniforms, options = {}) {
  if (material.userData.vegetationEnhanced) return material;
  const height = options.height ?? 0.65;
  const base = options.base ?? 0;
  const amount = options.amount ?? 1;
  const translucency = options.translucency ?? 0.24;
  material.side = THREE.DoubleSide;
  material.roughness = 0.82;
  if (material.emissive && material.color) {
    material.emissive.copy(material.color).multiplyScalar(0.18);
    material.emissiveIntensity = 0.25;
  }
  material.userData.vegetationEnhanced = true;
  material.userData.aoOccluder = false;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      uniform float uTime;
      uniform float uWindStrength;
      varying vec3 vVegetationNormal;
    ` + shader.vertexShader;
    const heightWeight = height > 0
      ? `smoothstep(${base.toFixed(3)}, ${(base + height).toFixed(3)}, position.y)`
      : '1.0';
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float vegetationHeight = ${heightWeight};
      vec3 vegetationOffset = vec3(0.0);
      #ifdef USE_INSTANCING
        vegetationOffset = instanceMatrix[3].xyz;
      #endif
      float vegetationPhase = uTime * 1.35 + dot(position.xz + vegetationOffset.xz, vec2(0.37, 0.23));
      float vegetationSway = sin(vegetationPhase) * uWindStrength * ${amount.toFixed(3)} * vegetationHeight;
      transformed.x += vegetationSway;
      transformed.z += cos(vegetationPhase * 0.83) * uWindStrength * ${(amount * 0.55).toFixed(3)} * vegetationHeight;
    `);
    shader.vertexShader = shader.vertexShader.replace('#include <defaultnormal_vertex>', `
      #include <defaultnormal_vertex>
      #ifdef USE_INSTANCING
        vVegetationNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
      #else
        vVegetationNormal = normalize(mat3(modelMatrix) * objectNormal);
      #endif
    `);
    shader.fragmentShader = `
      uniform vec3 uSunDirection;
      varying vec3 vVegetationNormal;
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      float vegetationBacklight = pow(max(dot(-normalize(vVegetationNormal), normalize(uSunDirection)), 0.0), 2.0);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vegetationBacklight * ${translucency.toFixed(3)};
    `);
  };
  material.customProgramCacheKey = () => `vegetation-${height}-${base}-${amount}-${translucency}`;
  material.needsUpdate = true;
  return material;
}
