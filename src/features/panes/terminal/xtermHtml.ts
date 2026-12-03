import { xtermCss, xtermJs } from './xtermAssets.generated';

export type XtermHtmlOptions = {
  columns: number;
  rows: number;
  fontSize: number;
  theme: Record<string, string>;
  disableStdin?: boolean;
};

export function frameInjection(text: string) {
  const message = JSON.stringify({ text, full: true }).replace(/</g, '\\u003c');
  return `window.herdrApplyFrame(${message});true;`;
}

export function terminalFrameInjection(frame: { text: string; full: boolean }) {
  const message = JSON.stringify(frame).replace(/</g, '\\u003c');
  return `window.herdrApplyFrame(${message});true;`;
}

export function buildXtermHtml(options: XtermHtmlOptions) {
  const columns = Math.max(1, Math.min(1000, Math.floor(options.columns)));
  const rows = Math.max(1, Math.min(500, Math.floor(options.rows)));
  const fontSize = Math.max(8, Math.min(28, Math.floor(options.fontSize)));
  const serializedOptions = JSON.stringify({
    cols: columns,
    rows,
    fontSize,
    disableStdin: options.disableStdin ?? false,
    theme: options.theme,
  }).replace(/</g, '\\u003c');
  const safeJs = xtermJs.replace(/<\/script/gi, '<\\/script');
  const safeCss = xtermCss.replace(/<\/style/gi, '<\\/style');

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>${safeCss}
*{box-sizing:border-box}html,body{position:fixed;inset:0;margin:0;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:${options.theme.background};color:${options.theme.foreground};-webkit-text-size-adjust:none}#viewport{position:absolute;inset:0;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;overscroll-behavior:contain;contain:layout paint;background:${options.theme.background}}#terminal{position:absolute;inset:0;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:${options.theme.background}}#terminal .xterm{width:100%;height:100%;min-width:0;min-height:0;padding:8px;overflow:hidden;background:${options.theme.background}}#terminal .xterm-viewport{background-color:${options.theme.background}!important;overflow:hidden!important;max-height:100%}</style></head><body><div id="viewport"><div id="terminal"></div></div><script>${safeJs}</script><script>
(function(){
  var config=${serializedOptions};
  var term=new Terminal({cols:config.cols,rows:config.rows,fontSize:config.fontSize,fontFamily:'monospace',lineHeight:1.15,scrollback:0,cursorBlink:false,disableStdin:config.disableStdin,allowTransparency:false,theme:config.theme,convertEol:true});
  term.open(document.getElementById('terminal'));
  window.herdrApplyFrame=function(frame){if(!frame||typeof frame.text!=='string')return;term.write((frame.full?'\\x1b[2J\\x1b[H':'')+frame.text);};
  term.onData(function(data){if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:'input',data:data}));}});
  var viewport=document.getElementById('viewport');
  var canvas=document.createElement('canvas');
  var context=canvas.getContext('2d');
  var lastColumns=0,lastRows=0;
  var fitScheduled=false;
  function cellSize(){
    var cell=term._core&&term._core._renderService&&term._core._renderService.dimensions&&term._core._renderService.dimensions.css&&term._core._renderService.dimensions.css.cell;
    if(cell&&cell.width>0&&cell.height>0)return {width:cell.width,height:cell.height};
    context.font=config.fontSize+'px monospace';
    return {width:context.measureText('W').width||config.fontSize*0.61,height:config.fontSize*1.15};
  }
  function fit(){
    var width=viewport.clientWidth,height=viewport.clientHeight;
    if(width<32||height<32)return;
    var cell=cellSize();
    var columns=Math.max(1,Math.min(1000,Math.floor((width-16)/cell.width)));
    var rows=Math.max(1,Math.min(500,Math.floor((height-16)/cell.height)));
    if(columns!==term.cols||rows!==term.rows)term.resize(columns,rows);
  }
  function scheduleFit(){
    if(fitScheduled)return;
    fitScheduled=true;
    requestAnimationFrame(function(){fitScheduled=false;fit();});
  }
  term.onResize(function(size){
    if(size.cols===lastColumns&&size.rows===lastRows)return;
    lastColumns=size.cols;lastRows=size.rows;
    if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({type:'resize',columns:size.cols,rows:size.rows}));
  });
  window.herdrReady=true;
  requestAnimationFrame(function(){fit();lastColumns=term.cols;lastRows=term.rows;if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready',columns:term.cols,rows:term.rows}));});
  if(window.ResizeObserver)new ResizeObserver(scheduleFit).observe(viewport);else window.addEventListener('resize',scheduleFit);
  if(window.visualViewport)window.visualViewport.addEventListener('resize',scheduleFit);
  document.getElementById('viewport').addEventListener('click',function(){term.focus();if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({type:'focus'}));});
})();
</script></body></html>`;
}
