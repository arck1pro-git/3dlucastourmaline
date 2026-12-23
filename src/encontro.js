// Aplicar depois de comLeve('bairro') e antes de preparar, vigiar e soltar.
// O complemento fica sob a mesma origem da R30. O passeio termina na via já existente.
export function ajustarEncontro(bairro, encontro) {
  const ajuste = encontro.getObjectByName('R30_ALINHAR_BAIRRO');
  let solo;
  bairro.traverse(o => { if (o.isMesh && o.material?.name === 'chao_perto') solo=o; });
  if (!ajuste?.isMesh || !solo || solo.geometry.attributes.position.count!==2746)
    throw Error('O bairro não corresponde à base da R30. Confira o arquivo de terreno.');
  const anteriores = new Set([solo.geometry, ...(solo.userData.niveis||[]).map(n=>n[1])]);
  delete solo.userData.niveis;
  delete solo.userData.trechos;
  // A geometria local usa o mesmo UV, origem e escala do nó de chão.
  solo.geometry = ajuste.geometry;
  solo.geometry.computeBoundingBox();
  solo.geometry.computeBoundingSphere();
  solo.userData.encontroR30 = true;
  ajuste.removeFromParent();
  ajuste.material.dispose();
  for (const g of anteriores) g.dispose();
  return encontro;
}

