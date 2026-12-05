'use strict';
if (parent !== window && location.search === '?preview=draft') {
  const snapshot = parent.getPortfolioPreview?.(window);
  if(snapshot){
    Object.assign(portfolioContent,snapshot.data);
    window.editorPreview=snapshot;
    document.addEventListener('submit',event=>{
      event.preventDefault();event.stopImmediatePropagation();
      alert('В предпросмотре заявка не отправляется.');
    },true);
  }
}
