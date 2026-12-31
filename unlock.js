window.archiveRead = async function(name) {
  const response = await fetch('./' + name + '.bin');
  if (!response.ok) throw new Error('Missing asset: ' + name);
  return response.arrayBuffer();
};
window.archiveCovers = await Promise.all(['front.png', 'back.png'].map(async name => URL.createObjectURL(new Blob([await window.archiveRead(name)], {type:'image/png'}))));
await import('./gift.js');
