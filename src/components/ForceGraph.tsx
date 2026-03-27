import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';

export interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  name: string;
  type: 'root' | 'repo' | 'dev' | 'pr';
  val: number;
  avatar?: string;
  color?: string;
}

export interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  type?: 'pr' | 'dev' | 'repo' | 'root';
}

interface ForceGraphProps {
  nodes: GraphNode[];
  links: GraphLink[];
  onNodeClick?: (node: GraphNode) => void;
  selectedNodeId?: string | null;
}

export default function ForceGraph({ nodes, links, onNodeClick, selectedNodeId }: ForceGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphLink> | null>(null);
  const gRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);

  // Initialize SVG and Simulation ONCE
  useEffect(() => {
    if (!containerRef.current || !svgRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const g = svg.append('g');
    gRef.current = g;

    svg.append('defs'); // For clip paths

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });
      
    svg.call(zoom);
    svg.call(zoom.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(0.8));

    const simulation = d3.forceSimulation<GraphNode>()
      .force('link', d3.forceLink<GraphNode, GraphLink>().id(d => d.id).distance(d => {
        return d.type === 'pr' ? 30 : d.type === 'dev' ? 100 : 150;
      }))
      .force('charge', d3.forceManyBody<GraphNode>().strength(d => d.type === 'root' ? -1000 : d.type === 'repo' ? -500 : d.type === 'dev' ? -300 : -15))
      .force('collide', d3.forceCollide<GraphNode>().radius(d => d.type === 'dev' ? 24 : d.type === 'root' ? 20 : d.type === 'repo' ? 16 : 4))
      .force('x', d3.forceX().strength(0.05))
      .force('y', d3.forceY().strength(0.05));

    simulationRef.current = simulation;

    return () => {
      simulation.stop();
    };
  }, []);

  // Update nodes and links when they change
  useEffect(() => {
    if (!simulationRef.current || !gRef.current || nodes.length === 0) return;

    const simulation = simulationRef.current;
    const g = gRef.current;
    const svg = d3.select(svgRef.current);

    // Preserve positions of existing nodes
    const oldNodes = new Map<string, GraphNode>(simulation.nodes().map(n => [n.id, n]));
    
    const updatedNodes = nodes.map(n => {
      const old = oldNodes.get(n.id);
      if (old) {
        return { ...n, x: old.x, y: old.y, vx: old.vx, vy: old.vy, fx: old.fx, fy: old.fy };
      }
      // For new PR nodes, start them near their developer node if possible
      if (n.type === 'pr') {
        const devLink = links.find(l => {
          const targetId = typeof l.target === 'string' ? l.target : l.target.id;
          return targetId === n.id;
        });
        if (devLink) {
          const sourceId = typeof devLink.source === 'string' ? devLink.source : devLink.source.id;
          const devNode = oldNodes.get(sourceId);
          if (devNode && devNode.x !== undefined && devNode.y !== undefined) {
            return { ...n, x: devNode.x + (Math.random() - 0.5) * 10, y: devNode.y + (Math.random() - 0.5) * 10 };
          }
        }
      }
      return { ...n };
    });

    const updatedLinks = links.map(l => ({ ...l }));

    simulation.nodes(updatedNodes);
    (simulation.force('link') as d3.ForceLink<GraphNode, GraphLink>).links(updatedLinks);
    simulation.alpha(0.3).restart();

    // Calculate connected nodes if there's a selection
    const connectedNodeIds = new Set<string>();
    const connectedLinkIds = new Set<string>();
    
    if (selectedNodeId) {
      connectedNodeIds.add(selectedNodeId);
      connectedNodeIds.add('root'); // Always highlight root in a trail
      
      const selectedNode = updatedNodes.find(n => n.id === selectedNodeId);
      
      if (selectedNode?.type === 'dev') {
        connectedLinkIds.add(`root-${selectedNodeId}`);
        
        const prIds = new Set<string>();
        updatedLinks.forEach(l => {
          const sourceId = typeof l.source === 'string' ? l.source : l.source.id;
          const targetId = typeof l.target === 'string' ? l.target : l.target.id;
          if (sourceId === selectedNodeId && l.type === 'dev') {
            prIds.add(targetId);
            connectedNodeIds.add(targetId);
            connectedLinkIds.add(`${sourceId}-${targetId}`);
          }
        });
        
        const repoIds = new Set<string>();
        updatedLinks.forEach(l => {
          const sourceId = typeof l.source === 'string' ? l.source : l.source.id;
          const targetId = typeof l.target === 'string' ? l.target : l.target.id;
          if (prIds.has(sourceId) && l.type === 'repo') {
            repoIds.add(targetId);
            connectedNodeIds.add(targetId);
            connectedLinkIds.add(`${sourceId}-${targetId}`);
          }
        });
        
        repoIds.forEach(repoId => {
          connectedLinkIds.add(`root-${repoId}`);
        });
      } else if (selectedNode?.type === 'repo') {
        connectedLinkIds.add(`root-${selectedNodeId}`);
        
        const prIds = new Set<string>();
        updatedLinks.forEach(l => {
          const sourceId = typeof l.source === 'string' ? l.source : l.source.id;
          const targetId = typeof l.target === 'string' ? l.target : l.target.id;
          if (targetId === selectedNodeId && l.type === 'repo') {
            prIds.add(sourceId);
            connectedNodeIds.add(sourceId);
            connectedLinkIds.add(`${sourceId}-${targetId}`);
          }
        });
        
        const devIds = new Set<string>();
        updatedLinks.forEach(l => {
          const sourceId = typeof l.source === 'string' ? l.source : l.source.id;
          const targetId = typeof l.target === 'string' ? l.target : l.target.id;
          if (prIds.has(targetId) && l.type === 'dev') {
            devIds.add(sourceId);
            connectedNodeIds.add(sourceId);
            connectedLinkIds.add(`${sourceId}-${targetId}`);
          }
        });
        
        devIds.forEach(devId => {
          connectedLinkIds.add(`root-${devId}`);
        });
      } else if (selectedNode?.type === 'pr') {
        let devId: string | null = null;
        let repoId: string | null = null;
        
        updatedLinks.forEach(l => {
          const sourceId = typeof l.source === 'string' ? l.source : l.source.id;
          const targetId = typeof l.target === 'string' ? l.target : l.target.id;
          if (targetId === selectedNodeId && l.type === 'dev') {
            devId = sourceId;
            connectedNodeIds.add(sourceId);
            connectedLinkIds.add(`${sourceId}-${targetId}`);
          }
          if (sourceId === selectedNodeId && l.type === 'repo') {
            repoId = targetId;
            connectedNodeIds.add(targetId);
            connectedLinkIds.add(`${sourceId}-${targetId}`);
          }
        });
        
        if (devId) connectedLinkIds.add(`root-${devId}`);
        if (repoId) connectedLinkIds.add(`root-${repoId}`);
      } else {
        // Fallback
        updatedLinks.forEach(l => {
          const sourceId = typeof l.source === 'string' ? l.source : l.source.id;
          const targetId = typeof l.target === 'string' ? l.target : l.target.id;
          if (sourceId === selectedNodeId || targetId === selectedNodeId) {
            connectedNodeIds.add(sourceId);
            connectedNodeIds.add(targetId);
            connectedLinkIds.add(`${sourceId}-${targetId}`);
          }
        });
      }
    }

    // Draw links
    const link = g.selectAll('.link')
      .data(updatedLinks, (d: any) => {
         const sourceId = typeof d.source === 'string' ? d.source : d.source.id;
         const targetId = typeof d.target === 'string' ? d.target : d.target.id;
         return `${sourceId}-${targetId}`;
      })
      .join('line')
      .attr('class', 'link')
      .attr('stroke', d => {
        if (d.type === 'root') return '#ffffff40';
        if (d.type === 'repo') return '#818cf840'; // Repo color with opacity
        const sourceId = typeof d.source === 'string' ? d.source : d.source.id;
        const sourceNode = updatedNodes.find(n => n.id === sourceId);
        return (sourceNode?.color || '#475569') + '40';
      })
      .attr('stroke-width', d => {
        return d.type === 'root' ? 2 : 1;
      })
      .attr('opacity', d => {
        if (!selectedNodeId) return 1;
        const sourceId = typeof d.source === 'string' ? d.source : d.source.id;
        const targetId = typeof d.target === 'string' ? d.target : d.target.id;
        return connectedLinkIds.has(`${sourceId}-${targetId}`) ? 1 : 0.1;
      });

    // Draw nodes
    const node = g.selectAll('.node')
      .data(updatedNodes, (d: any) => d.id)
      .join(
        enter => {
          const nodeEnter = enter.append('g')
            .attr('class', 'node')
            .style('cursor', d => d.type === 'dev' ? 'pointer' : 'default')
            .on('click', (event, d) => {
              if (onNodeClick) onNodeClick(d);
            })
            .call(d3.drag<SVGGElement, GraphNode>()
              .on('start', dragstarted)
              .on('drag', dragged)
              .on('end', dragended));

          // PR nodes
          nodeEnter.filter(d => d.type === 'pr')
            .append('circle')
            .attr('r', 3)
            .attr('fill', d => d.color || '#94a3b8')
            .attr('opacity', 0.8);

          // Root node
          const rootNode = nodeEnter.filter(d => d.type === 'root');
          rootNode.append('circle')
            .attr('r', 12)
            .attr('fill', '#ffffff')
            .style('filter', 'drop-shadow(0 0 10px rgba(255,255,255,0.8))');
            
          rootNode.append('text')
            .text(d => d.name)
            .attr('y', 24)
            .attr('text-anchor', 'middle')
            .attr('fill', '#ffffff')
            .attr('font-size', '14px')
            .attr('font-weight', 'bold')
            .style('text-shadow', '0 2px 4px rgba(0,0,0,0.8)');

          // Repo node
          const repoNode = nodeEnter.filter(d => d.type === 'repo');
          repoNode.append('circle')
            .attr('r', 8)
            .attr('fill', '#818cf8')
            .style('filter', 'drop-shadow(0 0 5px rgba(129,140,248,0.8))');
            
          repoNode.append('text')
            .text(d => d.name)
            .attr('y', 20)
            .attr('text-anchor', 'middle')
            .attr('fill', '#818cf8')
            .attr('font-size', '12px')
            .attr('font-weight', 'bold')
            .style('text-shadow', '0 1px 2px rgba(0,0,0,0.8)');

          // Developer nodes
          const devNodes = nodeEnter.filter(d => d.type === 'dev');
          
          const defs = svg.select('defs');
          devNodes.each(function(d) {
            defs.append('clipPath')
              .attr('id', `clip-${d.id}`)
              .append('circle')
              .attr('r', 16);
          });

          devNodes.append('image')
            .attr('href', d => d.avatar || '')
            .attr('x', -16)
            .attr('y', -16)
            .attr('width', 32)
            .attr('height', 32)
            .attr('clip-path', d => `url(#clip-${d.id})`);

          devNodes.append('circle')
            .attr('r', 16)
            .attr('fill', 'none')
            .attr('stroke', d => d.color || '#ffffff')
            .attr('stroke-width', 2);

          devNodes.append('text')
            .text(d => d.name)
            .attr('x', 22)
            .attr('y', 4)
            .attr('fill', '#e2e8f0')
            .attr('font-size', '12px')
            .attr('font-family', 'sans-serif')
            .style('text-shadow', '0 1px 3px rgba(0,0,0,0.8)');

          return nodeEnter;
        },
        update => update,
        exit => exit.remove()
      )
      .attr('opacity', d => {
        if (!selectedNodeId) return 1;
        return connectedNodeIds.has(d.id) ? 1 : 0.1;
      });

    simulation.on('tick', () => {
      link
        .attr('x1', d => (d.source as GraphNode).x || 0)
        .attr('y1', d => (d.source as GraphNode).y || 0)
        .attr('x2', d => (d.target as GraphNode).x || 0)
        .attr('y2', d => (d.target as GraphNode).y || 0);

      node
        .attr('transform', d => `translate(${d.x || 0},${d.y || 0})`);
    });

    function dragstarted(event: d3.D3DragEvent<SVGGElement, GraphNode, GraphNode>, d: GraphNode) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      d.fx = d.x;
      d.fy = d.y;
    }
    
    function dragged(event: d3.D3DragEvent<SVGGElement, GraphNode, GraphNode>, d: GraphNode) {
      d.fx = event.x;
      d.fy = event.y;
    }
    
    function dragended(event: d3.D3DragEvent<SVGGElement, GraphNode, GraphNode>, d: GraphNode) {
      if (!event.active) simulation.alphaTarget(0);
      d.fx = null;
      d.fy = null;
    }

  }, [nodes, links, selectedNodeId, onNodeClick]);

  return (
    <div ref={containerRef} className="w-full h-full overflow-hidden bg-[#0b0f19]">
      <svg ref={svgRef} className="w-full h-full" />
    </div>
  );
}

