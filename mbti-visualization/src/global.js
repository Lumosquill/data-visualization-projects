import * as d3 from "d3";
import worldData from "./assets/worldmap.json"; 
import mbtiDataUrl from "./assets/mbti_data.csv?url";

export class MbtiGlobeApp {
  constructor(svgSelector) {
    // 1. 基础画布与投影

    this.width = window.innerWidth;
    this.height = window.innerHeight;

    this.svg = d3.select(svgSelector)
      .attr("width", this.width)
      .attr("height", this.height)
      .style("background", "#ffffff");

    this.projection = d3.geoOrthographic()
      .scale(Math.min(this.width, this.height) / 2.5)
      .translate([this.width / 2, this.height / 2])
      .rotate([0, -20]);

    this.path = d3.geoPath().projection(this.projection);

    // 2. 四维度配色

    this.dimensions = [
      { 
        id: "EI", name: "外倾 (E) / 内倾 (I)", color: d3.interpolateYlOrRd,
        labelHigh: "外倾 (E)", labelLow: "内倾 (I)" 
      }, 
      { 
        id: "SN", name: "实感 (S) / 直觉 (N)", color: d3.interpolatePurples,
        labelHigh: "直觉 (N)", labelLow: "实感 (S)" 
      },   
      { 
        id: "TF", name: "逻辑 (T) / 情感 (F)", color: d3.interpolateBlues,
        labelHigh: "逻辑 (T)", labelLow: "情感 (F)" 
      },   
      { 
        id: "JP", name: "判断 (J) / 知觉 (P)", color: d3.interpolateYlGn,
        labelHigh: "判断 (J)", labelLow: "知觉 (P)" 
      }    
    ];
    
    this.currentDim = this.dimensions[0]; 

    // 3. UI 元素
    
    // (1) 切换按钮
    this.uiContainer = d3.select("body").append("div")
      .style("position", "absolute")
      .style("top", "30px")
      .style("left", "30px")
      .style("z-index", "1000");

    // (2) 标题
    const titleContainer = d3.select("body").append("div")
      .style("position", "absolute")
      .style("top", "15px")
      .style("left", "0")
      .style("width", "105%") 
      .style("text-align", "center") 
      .style("z-index", "900");
 
    titleContainer.append("div")
      .style("font-family", "'Microsoft YaHei', sans-serif")
      .style("font-size", "23px") 
      .style("color", "#333") 
      .style("letter-spacing", "2.5px") 
      .text("全球 MBTI 人格类型分布可视化");

    // (3) Tooltip
    d3.select("body").selectAll(".tooltip").remove();
    this.tooltip = d3.select("body")
      .append("div")
      .attr("class", "tooltip")
      .style("position", "absolute")
      .style("opacity", 0)
      .style("background", "rgba(255, 255, 255, 0.98)")
      .style("color", "#333")
      .style("padding", "12px 16px")
      .style("border-radius", "8px")
      .style("font-size", "13px")
      .style("pointer-events", "none")
      .style("border", "1px solid #e0e0e0")
      .style("box-shadow", "0 6px 16px rgba(0,0,0,0.1)")
      .style("line-height", "1.6")
      .style("min-width", "200px");
  }

 
  // 4. 数据加载与处理

  async init() {
    try {
      const mbtiCsv = await d3.csv(mbtiDataUrl);
      const dimensionData = {}; 

      // 计算每个国家在四个维度的得分
      mbtiCsv.forEach(d => {
        if (!d.Country) return;
        const c = d.Country.trim();
        const getSum = (letters) => {
          let sum = 0;
          Object.keys(d).forEach(type => {
            if (type === 'Country') return;
            if (type.includes(letters)) sum += +d[type];
          });
          return sum;
        };
        dimensionData[c] = {
          EI: getSum("E"), SN: getSum("N"), TF: getSum("T"), JP: getSum("J")  
        };
      });
      
      this.createControls(worldData, dimensionData);
      this.render(worldData, dimensionData);
    } catch (err) {
      console.error("加载出错:", err);
    }
  }

  // 5. 创建控制按钮
  createControls(world, dimensionData) {
    this.dimensions.forEach(dim => {
      this.uiContainer.append("button")
        .text(dim.name)
        .style("width", "140px")        
        .style("text-align", "center")  
        .style("display", "block")
        .style("margin-bottom", "10px") 
        .style("padding", "10px 0")     
        .style("background", "#fff")
        .style("color", "#666")
        .style("border", "1px solid #eee") 
        .style("cursor", "pointer")
        .style("border-radius", "4px")
        .style("font-family", "'Microsoft YaHei', sans-serif")
        .style("font-size", "13px")
        .style("letter-spacing", "1px")
        .style("transition", "all 0.3s ease")
        .on("click", (event) => {
          // 按钮切换逻辑
          this.uiContainer.selectAll("button")
            .style("background", "#fff")
            .style("border-color", "#eee")
            .style("color", "#666")
            .style("font-weight", "normal");
            
          d3.select(event.currentTarget)
            .style("background", "#f5f5f5") 
            .style("border-color", "#ccc")
            .style("color", "#000") 
            .style("font-weight", "600");
          
          this.currentDim = dim;
          this.render(world, dimensionData);
        });
    });
    
    // 默认高亮第一个按钮
    this.uiContainer.select("button")
        .style("background", "#f5f5f5")
        .style("border-color", "#ccc")
        .style("color", "#000")
        .style("font-weight", "600");
  }

  // 6. 核心渲染函数

  render(world, dimensionData) {
    const svg = this.svg;
    const path = this.path;
    const dim = this.currentDim;

    // --- 颜色比例尺 ---
    const values = Object.values(dimensionData).map(d => d[dim.id]);
    const minVal = d3.min(values) || 30; 
    const maxVal = d3.max(values) || 70;
    const colorScale = d3.scaleSequential(dim.color).domain([minVal, maxVal]); 

    svg.selectAll("*").remove();

    // --- 绘制海洋  ---
    const defs = svg.append("defs");
    const sphereGrad = defs.append("radialGradient")
      .attr("id", "sphereGrad").attr("cx", "50%").attr("cy", "50%");
    sphereGrad.append("stop").attr("offset", "0%").attr("stop-color", "#ffffff");
    sphereGrad.append("stop").attr("offset", "100%").attr("stop-color", "#eef2f5");

    svg.append("path")
      .datum({ type: "Sphere" })
      .attr("d", path)
      .attr("fill", "url(#sphereGrad)")
      .attr("stroke", "#e0e0e0")
      .attr("stroke-width", 0.5);

    // --- 绘制国家 ---
    svg.selectAll("path.country")
      .data(world.features)
      .enter()
      .append("path")
      .attr("d", path)
      .attr("fill", d => {
        let name = d.properties.name;
        if (name === "Taiwan") name = "China"; 
        const data = dimensionData[name];
        if (!data) return "#f0f0f0"; 
        return colorScale(data[dim.id]);
      })
      .attr("stroke", "#ffffff")
      .attr("stroke-width", 0.6) 
      .on("mouseover", (event, d) => {
        // --- 鼠标悬停 ---
        d3.select(event.currentTarget)
            .attr("stroke", "#333") 
            .attr("stroke-width", 1)
            .raise(); 
        
        let originalName = d.properties.name;
        let queryName = originalName;

        if (originalName === "Taiwan") {
            queryName = "China";
            originalName = "China"; 
        }

        const data = dimensionData[queryName];
        let html = `<div style="font-size:15px; font-weight:bold; color:#000; margin-bottom:10px; font-family:'Helvetica Neue', sans-serif">${originalName}</div>`;
        
        if (data) {
           // 计算拔河条数据
           const score = data[dim.id];
           const percentHigh = score.toFixed(1);
           const percentLow = (100 - score).toFixed(1);
           
           const isHighDom = score >= 50; 
           const barWidth = isHighDom ? percentHigh : percentLow;
           const alignStyle = isHighDom ? "justify-content: flex-end" : "justify-content: flex-start";
           
           const styleLow = !isHighDom ? "color:#000; font-weight:bold" : "color:#999";
           const styleHigh = isHighDom ? "color:#000; font-weight:bold" : "color:#999";
           const barColor = colorScale(score);

           html += `
             <div style="font-size:12px; margin-bottom:4px; display:flex; justify-content:space-between;">
               <span style="${styleLow}">${dim.labelLow} ${percentLow}%</span>
               <span style="${styleHigh}">${percentHigh}% ${dim.labelHigh}</span>
             </div>
             <div style="width:100%; height:8px; background:#f0f0f0; border-radius:4px; display:flex; ${alignStyle}; margin-bottom:8px;">
                <div style="width:${barWidth}%; height:100%; background:${barColor}; border-radius:4px;"></div>
             </div>
             <div style="margin-top:6px; font-size:12px; color:#888;">
                主导倾向: <span style="color:#000; font-weight:bold">${isHighDom ? dim.labelHigh : dim.labelLow}</span>
             </div>
           `;
        } else {
           html += `<div style="color:#999; font-size:12px">暂无数据</div>`;
        }
        
        this.tooltip.style("opacity", 1).html(html)
           .style("left", (event.pageX + 15) + "px")
           .style("top", (event.pageY + 15) + "px");
      })
      .on("mouseout", (event) => {
        d3.select(event.currentTarget).attr("stroke", "#ffffff").attr("stroke-width", 0.6);
        this.tooltip.style("opacity", 0);
      });

    // --- 拖拽 ---
    svg.call(d3.drag().on("drag", (event) => {
      const r = this.projection.rotate();
      this.projection.rotate([r[0] + event.dx * 0.5, r[1] - event.dy * 0.5]);
      svg.selectAll("path").attr("d", path);
    }));
    
 
    // 7. 图例与说明
    
    // (1) 渐变图例
    const legendGradientId = "legend-grad-" + dim.id;
    svg.select("#" + legendGradientId).remove();

    const legendGradient = defs.append("linearGradient")
      .attr("id", legendGradientId)
      .attr("x1", "0%").attr("y1", "0%")
      .attr("x2", "100%").attr("y2", "0%");

    const stopCount = 10;
    for (let i = 0; i <= stopCount; i++) {
      const offset = i / stopCount;
      const value = minVal + offset * (maxVal - minVal);
      legendGradient.append("stop")
        .attr("offset", (offset * 100) + "%")
        .attr("stop-color", colorScale(value));
    }

    const legendW = 180;
    const legendH = 8;
    const legendPaddingRight = 70;
    const legendPaddingBottom = 60;
    const legendX = this.width - legendW - legendPaddingRight;
    const legendY = this.height - legendPaddingBottom;

    const legendGroup = svg.append("g")
      .attr("class", "legend")
      .attr("transform", `translate(${legendX}, ${legendY})`);

    legendGroup.append("rect")
      .attr("width", legendW)
      .attr("height", legendH)
      .style("fill", `url(#${legendGradientId})`)
      .style("rx", 4);

    legendGroup.append("text")
      .attr("x", -10)
      .attr("y", legendH / 2 + 5)
      .attr("text-anchor", "end")
      .style("font-size", "12px")
      .style("fill", "#666")
      .style("font-family", "'Microsoft YaHei', sans-serif")
      .text(dim.labelLow);

    legendGroup.append("text")
      .attr("x", legendW + 10)
      .attr("y", legendH / 2 + 5)
      .attr("text-anchor", "start")
      .style("font-size", "12px")
      .style("fill", "#666")
      .style("font-family", "'Microsoft YaHei', sans-serif")
      .text(dim.labelHigh);

    // (2) 说明文字
    svg.append("text")
      .attr("x", this.width / 2)
      .attr("y", this.height - 30)
      .attr("text-anchor", "middle")
      .attr("fill", "#888") 
      .style("font-size", "13px")
      .style("letter-spacing", "2px") 
      .style("font-family", "'Helvetica Neue', 'Microsoft YaHei', sans-serif")
      .text(`当前视角 : ${dim.name} 全球分布`);
  }
}