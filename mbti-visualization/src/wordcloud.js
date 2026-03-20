import * as d3 from "d3";
import cloud from "d3-cloud";
import { mbtiWordData } from "./assets/word_data.js";

export class MbtiWordCloud {
  constructor(containerSelector) {
    this.container = d3.select(containerSelector);
    
    // 定义16种人格类型
    this.types = [
      "INTJ", "INTP", "ENTJ", "ENTP",
      "INFJ", "INFP", "ENFJ", "ENFP",
      "ISTJ", "ISFJ", "ESTJ", "ESFJ",
      "ISTP", "ISFP", "ESTP", "ESFP"
    ];

    // 颜色配置映射
    this.colorMap = {
      "INTJ": "#7986cb", "INTP": "#7986cb", "ENTJ": "#5c6bc0", "ENTP": "#5c6bc0", 
      "INFJ": "#81c784", "INFP": "#81c784", "ENFJ": "#4caf50", "ENFP": "#4caf50", 
      "ISTJ": "#64b5f6", "ISFJ": "#64b5f6", "ESTJ": "#2196f3", "ESFJ": "#2196f3", 
      "ISTP": "#ffb74d", "ISFP": "#ffb74d", "ESTP": "#ff9800", "ESFP": "#ff9800"  
    };
  }

  // 1. 初始化：构建页面结构与样式
  init() {
    const styleId = 'mbti-cloud-style';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.innerHTML = `
        body { overflow-x: hidden; }
        .mbti-cloud-section * { box-sizing: border-box; }
        .mbti-cloud-text { transition: all 0.2s ease-out; cursor: pointer; }
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&display=swap');
      `;
      document.head.appendChild(style);
    }
    const section = this.container.append("div")
      .attr("class", "mbti-cloud-section")
      .style("width", "100vw") 
      .style("position", "relative")
      .style("left", "50%")
      .style("right", "50%")
      .style("margin-left", "-50vw")
      .style("margin-right", "-50vw")
      .style("background", "radial-gradient(circle at center, #fdfbf7 0%, #f3f4f6 100%)")
      .style("padding", "60px 0 100px 0")
      .style("margin-top", "0");

    const contentWrapper = section.append("div")
      .style("width", "100%")
      .style("max-width", "1250px") 
      .style("margin", "0 auto")    
      .style("padding", "0 20px");

    // 标题
    contentWrapper.append("div")
      .style("text-align", "center")
      .style("margin-bottom", "50px")
      .html(`
        <h2 style="font-family:'Oswald', 'Helvetica Neue', sans-serif; font-weight:400; font-size:32px; color:#444; margin:0; letter-spacing:2px;">MBTI PERSONA CLOUDS</h2>
        <div style="width:50px; height:2px; background:#ddd; margin:12px auto;"></div>
        <!-- 新增中文副标题 -->
        <div style="font-family:'Microsoft YaHei', sans-serif; font-size:14px; color:#888; letter-spacing:3px; margin-top:12px;">十六人格·词云印象</div>
      `);

    const grid = contentWrapper.append("div")
      .style("display", "grid")
      .style("width", "100%")
      .style("grid-template-columns", "repeat(auto-fit, minmax(210px, 1fr))") 
      .style("gap", "20px")
      .style("justify-content", "center");

    this.types.forEach(type => {
      const rawData = mbtiWordData[type] || [];
      const processedWords = this.processData(rawData); 
      this.createOrganicCloud(grid, type, processedWords);
    });
  }

  // 2. 数据处理 
  processData(rawData) {
    if (!rawData || rawData.length === 0) return [];
    
    const uniqueMap = new Map();
    rawData.forEach(d => {
      const existing = uniqueMap.get(d.text);
      if (!existing || d.size > existing.size) {
        uniqueMap.set(d.text, { text: d.text, size: +d.size });
      }
    });
    
    const words = Array.from(uniqueMap.values());
    const sizeExtent = d3.extent(words, d => d.size);
    
    const fontScale = d3.scaleLinear().domain(sizeExtent).range([11, 28]); 
    const weightScale = d3.scaleQuantize().domain(sizeExtent).range([400, 500, 600, 700]);

    return words.map(d => ({
      text: d.text,
      size: fontScale(d.size),
      weight: weightScale(d.size),
      rotate: (Math.random() > 0.3) ? 0 : 90 
    })).sort((a, b) => b.size - a.size);
  }

  //3. 渲染：创建单个词云卡片
  createOrganicCloud(container, type, words) {
    // 创建卡片外层
    const wrapper = container.append("div")
      .style("position", "relative")
      .style("display", "flex")
      .style("flex-direction", "column")
      .style("align-items", "center")
      .style("width", "100%") 
      .style("height", "210px"); 

    // 头部 (图标 + 类型名称)
    const header = wrapper.append("div")
      .style("z-index", "10")
      .style("display", "flex")
      .style("flex-direction", "row")
      .style("align-items", "center")
      .style("justify-content", "center")
      .style("margin-bottom", "-8px");

    const imgUrl = new URL(`./assets/avatars/${type}.png`, import.meta.url).href;
    header.append("img")
      .attr("src", imgUrl)
      .style("width", "36px") 
      .style("height", "36px")
      .style("border-radius", "50%")
      .style("object-fit", "contain")
      .style("background", "#fff")
      .style("padding", "3px")
      .style("box-shadow", `0 0 10px ${this.colorMap[type]}30`)
      .on("error", function() { d3.select(this).style("display", "none"); });

    header.append("div")
      .text(type)
      .style("margin-left", "8px")
      .style("font-family", "'Oswald', -apple-system, sans-serif")
      .style("font-weight", "600") 
      .style("font-size", "18px")   
      .style("letter-spacing", "1.5px") 
      .style("color", this.colorMap[type]);

    const svgContainer = wrapper.append("div")
      .style("flex", "1")
      .style("width", "100%")
      .style("position", "relative");

    const layoutW = 240; 
    const layoutH = 160;

    const svg = svgContainer.append("svg")
      .attr("viewBox", `0 0 ${layoutW} ${layoutH}`)
      .attr("width", "100%")
      .attr("height", "100%")
      .style("overflow", "visible");

    const group = svg.append("g")
      .attr("transform", `translate(${layoutW / 2}, ${layoutH / 2})`);

    const draw = (drawnWords) => {
      group.selectAll("text")
        .data(drawnWords)
        .enter().append("text")
        .attr("class", "mbti-cloud-text") 
        .style("font-size", d => `${d.size}px`)
        .style("font-family", "'Oswald', -apple-system, sans-serif")
        .style("font-weight", d => d.weight)
        .style("fill", (d, i) => {
          const c = d3.color(this.colorMap[type]);
          const opacity = d.size > 22 ? 0.92 : (0.5 + (d.size / 45)); 
          c.opacity = opacity;
          return c;
        })
        .attr("text-anchor", "middle")
        .attr("transform", d => `translate(${d.x}, ${d.y})rotate(${d.rotate})`)
        .text(d => d.text)
        .style("opacity", 0)
        .transition().duration(800).delay((d, i) => i * 15)
        .style("opacity", 1);
      
      // 鼠标交互事件
      group.selectAll("text")
        .on("mouseover", function(event, d) {
          d3.select(this)
            .raise()
            .transition().duration(200)
            .style("opacity", 1) 
            .style("font-weight", "700") 
            .attr("transform", `translate(${d.x}, ${d.y})rotate(${d.rotate})scale(1.2)`); 
        })
        .on("mouseout", function(event, d) {
          d3.select(this)
            .transition().duration(200)
            .style("opacity", d.size > 22 ? 0.92 : (0.5 + (d.size / 45))) 
            .style("font-weight", d.weight)
            .attr("transform", `translate(${d.x}, ${d.y})rotate(${d.rotate})scale(1)`);
        });
    };

    // 启动 d3-cloud 布局计算
    cloud()
      .size([layoutW, layoutH])
      .words(words)
      .padding(4)
      .rotate(d => d.rotate)
      .font("Impact") 
      .fontSize(d => d.size)
      .on("end", draw)
      .start();
  }
}