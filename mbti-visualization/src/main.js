import { MbtiGlobeApp } from "./global.js";
import { MbtiWordCloud } from "./wordcloud.js";

document.addEventListener("DOMContentLoaded", () => {
  
  // 1. 启动地球仪 
  const globeApp = new MbtiGlobeApp("#globe-svg");
  globeApp.init();

  // 2. 启动词云
  const cloudApp = new MbtiWordCloud("#section-cloud");
  cloudApp.init();

});