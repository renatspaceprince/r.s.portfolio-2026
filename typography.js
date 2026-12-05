function bindWords(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement?.closest('script,style,textarea,[contenteditable="true"]')) return;
    const text = bindCopy(node.data);
    if (text !== node.data) node.data = text;
  } else {
    node.childNodes.forEach(bindWords);
  }
}
bindWords(document.body);
new MutationObserver(records => {
  for (const record of records) {
    if (record.type === 'characterData') bindWords(record.target);
    else record.addedNodes.forEach(bindWords);
  }
}).observe(document.body, {subtree:true, childList:true, characterData:true});
