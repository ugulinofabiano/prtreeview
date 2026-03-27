import React, { useState, useMemo, useEffect } from 'react';
import { Search, Github, Loader2, AlertCircle, Play, Pause, X, ChevronLeft, Menu } from 'lucide-react';
import { cn } from './utils';
import ForceGraph, { GraphNode, GraphLink } from './components/ForceGraph';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface PR {
  id: number;
  title: string;
  created_at: string;
  user: {
    login: string;
    avatar_url: string;
  };
}

interface DeveloperStats {
  name: string;
  size: number;
  avatar: string;
  color: string;
  percentage: number;
}

const RANK_COLORS = [
  '#fbbf24', // 1: Gold
  '#cbd5e1', // 2: Silver
  '#d97706', // 3: Bronze
  '#8b5cf6', // 4: Purple
  '#6366f1', // 5: Indigo
  '#ec4899', // 6: Pink
  '#14b8a6', // 7: Teal
  '#f43f5e', // 8: Rose
  '#3b82f6', // 9: Blue
  '#10b981', // 10: Emerald
];

function DeveloperDetails({ dev, activity, projects }: { dev: DeveloperStats, activity: any[], projects: Map<string, number> }) {
  return (
    <>
      <div className="flex items-center gap-4">
        <img src={dev.avatar} alt={dev.name} className="w-16 h-16 rounded-full border-2 border-slate-700" />
        <div>
          <h3 className="text-lg font-bold text-white">{dev.name}</h3>
          <p className="text-sm text-slate-400">{dev.size} Total PRs</p>
        </div>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Activity Timeline</h4>
        <div className="h-40 w-full bg-slate-900/50 rounded-lg p-2 border border-slate-800">
          {activity.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis 
                  dataKey="date" 
                  stroke="#64748b" 
                  fontSize={10} 
                  tickMargin={5}
                  minTickGap={20}
                />
                <YAxis 
                  stroke="#64748b" 
                  fontSize={10} 
                  width={20}
                  allowDecimals={false}
                />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '0.5rem', fontSize: '12px' }}
                  itemStyle={{ color: '#818cf8' }}
                />
                <Line 
                  type="monotone" 
                  dataKey="prs" 
                  name="PRs"
                  stroke={dev.color} 
                  strokeWidth={2}
                  dot={{ r: 2, fill: dev.color }}
                  activeDot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-500 text-sm">
              No activity data
            </div>
          )}
        </div>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Projects Contributed To</h4>
        <div className="space-y-2">
          {Array.from(projects.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([repo, count]) => (
              <div key={repo} className="flex items-center justify-between bg-slate-800/30 p-2 rounded-md border border-slate-800/50">
                <span className="text-sm text-slate-300 truncate pr-2" title={repo}>{repo}</span>
                <span className="text-xs font-mono bg-slate-800 px-2 py-1 rounded text-slate-400 flex-shrink-0">
                  {count} PR{count !== 1 ? 's' : ''}
                </span>
              </div>
            ))}
        </div>
      </div>
    </>
  );
}

export default function App() {
  const [repoInput, setRepoInput] = useState('facebook');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allPrData, setAllPrData] = useState<PR[]>([]);
  const [timeFilter, setTimeFilter] = useState('all');
  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [analyzedEntity, setAnalyzedEntity] = useState<string>('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'all' | 'top5' | 'fix' | 'languages' | 'projects'>('all');
  const [repoLanguages, setRepoLanguages] = useState<Record<string, string>>({});

  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);

  const filteredPrData = useMemo(() => {
    let data = allPrData;
    if (timeFilter !== 'all') {
      const now = new Date();
      const days = timeFilter === '7d' ? 7 : timeFilter === '30d' ? 30 : timeFilter === '90d' ? 90 : 365;
      const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      data = data.filter(pr => new Date(pr.created_at) >= cutoff);
    }
    if (selectedProjects.length > 0) {
      data = data.filter(pr => selectedProjects.includes((pr as any).repo_name));
    }
    return data;
  }, [allPrData, timeFilter, selectedProjects]);

  const prData = useMemo(() => filteredPrData.slice(0, playbackIndex), [filteredPrData, playbackIndex]);

  useEffect(() => {
    if (!isPlaying) return;
    
    const interval = setInterval(() => {
      setPlaybackIndex(prev => {
        if (prev >= filteredPrData.length) {
          setIsPlaying(false);
          return prev;
        }
        return Math.min(prev + playbackSpeed, filteredPrData.length);
      });
    }, 100);
    
    return () => clearInterval(interval);
  }, [isPlaying, filteredPrData.length, playbackSpeed]);

  useEffect(() => {
    setPlaybackIndex(filteredPrData.length);
  }, [filteredPrData.length]);

  const fetchPRs = async (e?: React.FormEvent, overrideInput?: string) => {
    if (e) e.preventDefault();
    
    const inputToUse = overrideInput || repoInput;
    if (!inputToUse.trim()) {
      setError('Please enter a valid organization, user, or repository');
      return;
    }

    if (overrideInput) {
      setRepoInput(overrideInput);
    }

    setLoading(true);
    setError(null);
    setAllPrData([]);
    setPlaybackIndex(0);
    setIsPlaying(false);
    setSelectedNodeId(null);
    setSelectedProjects([]);
    setAnalyzedEntity(inputToUse.trim());

    try {
      const isRepo = inputToUse.includes('/');
      let reposToFetch: string[] = [];
      const newRepoLanguages: Record<string, string> = {};

      if (isRepo) {
        reposToFetch = [inputToUse.trim()];
        const repoRes = await fetch(`https://api.github.com/repos/${inputToUse.trim()}`);
        if (repoRes.ok) {
          const repoData = await repoRes.json();
          newRepoLanguages[repoData.full_name] = repoData.language || 'Unknown';
        } else {
          const errorData = await repoRes.json().catch(() => null);
          if (repoRes.status === 404) throw new Error('Repository not found.');
          if (repoRes.status === 403 && (errorData?.message?.includes('rate limit') || errorData?.message?.includes('API rate limit'))) {
            throw new Error('GitHub API rate limit exceeded. Please try again later.');
          }
          throw new Error(`GitHub API error: ${errorData?.message || repoRes.statusText || repoRes.status}`);
        }
      } else {
        // Fetch repositories for the user/org
        const reposRes = await fetch(`https://api.github.com/users/${inputToUse.trim()}/repos?per_page=10&sort=updated`);
        if (!reposRes.ok) {
          const errorData = await reposRes.json().catch(() => null);
          if (reposRes.status === 404) throw new Error('User or Organization not found.');
          if (reposRes.status === 403 && (errorData?.message?.includes('rate limit') || errorData?.message?.includes('API rate limit'))) {
            throw new Error('GitHub API rate limit exceeded. Please try again later.');
          }
          throw new Error(`GitHub API error: ${errorData?.message || reposRes.statusText || reposRes.status}`);
        }
        const repos = await reposRes.json();
        reposToFetch = repos.map((r: any) => r.full_name);
        repos.forEach((r: any) => {
          newRepoLanguages[r.full_name] = r.language || 'Unknown';
        });
        
        if (reposToFetch.length === 0) {
          throw new Error('No repositories found for this user/organization.');
        }
      }
      
      setRepoLanguages(newRepoLanguages);

      // Fetch PRs for all identified repos (limit to 1 page per repo to avoid rate limits if many repos)
      const fetchPromises = reposToFetch.map(repoFullName => 
        fetch(`https://api.github.com/repos/${repoFullName}/pulls?state=all&per_page=${isRepo ? 100 : 30}&page=1`)
          .then(async res => {
            if (!res.ok) {
              if (res.status === 403) {
                const errorData = await res.json().catch(() => null);
                if (errorData?.message?.includes('rate limit') || errorData?.message?.includes('API rate limit')) {
                  throw new Error('GitHub API rate limit exceeded. Please try again later.');
                }
              }
              return []; // Skip failed repos silently to show what we can
            }
            return res.json().then(data => 
              data.map((pr: any) => ({ ...pr, repo_name: repoFullName })) // Inject repo name
            );
          })
          .catch(err => {
            if (err.message && err.message.includes('rate limit')) throw err;
            console.error(`Failed to fetch PRs for ${repoFullName}:`, err);
            return [];
          })
      );

      // If it's a single repo, fetch more pages
      if (isRepo) {
        const extraPages = [2, 3];
        extraPages.forEach(page => {
          fetchPromises.push(
            fetch(`https://api.github.com/repos/${inputToUse.trim()}/pulls?state=all&per_page=100&page=${page}`)
              .then(async res => {
                if (!res.ok) {
                  if (res.status === 403) {
                    const errorData = await res.json().catch(() => null);
                    if (errorData?.message?.includes('rate limit') || errorData?.message?.includes('API rate limit')) {
                      throw new Error('GitHub API rate limit exceeded. Please try again later.');
                    }
                  }
                  return [];
                }
                return res.json().then(data => 
                  data.map((pr: any) => ({ ...pr, repo_name: inputToUse.trim() }))
                );
              })
              .catch(err => {
                if (err.message && err.message.includes('rate limit')) throw err;
                console.error(`Failed to fetch extra PRs for ${inputToUse}:`, err);
                return [];
              })
          );
        });
      }

      const results = await Promise.all(fetchPromises);
      const fetchedPRs = results.flat() as (PR & { repo_name: string })[];
      
      if (fetchedPRs.length === 0) {
        setError('No pull requests found.');
      } else {
        fetchedPRs.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        setAllPrData(fetchedPRs);
        setPlaybackIndex(fetchedPRs.length);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setLoading(false);
    }
  };

  const { graphData, topDevelopers, topFixDevelopers, developerActivity, developerProjects } = useMemo(() => {
    if (filteredPrData.length === 0) return { graphData: { nodes: [], links: [] }, topDevelopers: [], topFixDevelopers: [], developerActivity: new Map(), developerProjects: new Map() };

    const devMap = new Map<string, DeveloperStats>();
    const totalPRs = prData.length;
    const devActivity = new Map<string, any[]>();
    const devProjects = new Map<string, Map<string, number>>();
    const devFixCount = new Map<string, number>();

    // Calculate stats
    prData.forEach(pr => {
      if (!pr.user) return;
      const login = pr.user.login;
      
      // Basic stats
      if (devMap.has(login)) {
        devMap.get(login)!.size += 1;
      } else {
        devMap.set(login, {
          name: login,
          size: 1,
          avatar: pr.user.avatar_url,
          color: '',
          percentage: 0
        });
      }

      const isFix = pr.title.toLowerCase().includes('fix');
      if (isFix) {
        devFixCount.set(login, (devFixCount.get(login) || 0) + 1);
      }

      // Projects
      if (!devProjects.has(login)) {
        devProjects.set(login, new Map());
      }
      const projects = devProjects.get(login)!;
      projects.set((pr as any).repo_name, (projects.get((pr as any).repo_name) || 0) + 1);

      // Activity
      if (!devActivity.has(login)) {
        devActivity.set(login, []);
      }
      const activity = devActivity.get(login)!;
      const dateStr = new Date(pr.created_at).toLocaleDateString();
      const existingDate = activity.find(a => a.date === dateStr);
      if (existingDate) {
        existingDate.prs += 1;
      } else {
        activity.push({ date: dateStr, prs: 1, timestamp: new Date(pr.created_at).getTime() });
      }
    });

    // Sort activity by date
    devActivity.forEach(activity => {
      activity.sort((a, b) => a.timestamp - b.timestamp);
    });

    // Sort and assign colors/percentages
    const sortedDevs = Array.from(devMap.values()).sort((a, b) => b.size - a.size);
    sortedDevs.forEach((dev, idx) => {
      dev.color = RANK_COLORS[idx % RANK_COLORS.length];
      dev.percentage = totalPRs > 0 ? (dev.size / totalPRs) * 100 : 0;
    });

    const topFixDevelopers = Array.from(devFixCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => {
        const dev = devMap.get(name)!;
        return {
          ...dev,
          fixCount: count
        };
      });

    // Build Graph Data
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    const addedRepos = new Set<string>();

    // Add Root Node (Organization or User)
    const rootName = analyzedEntity.split('/')[0] || 'Root';
    nodes.push({
      id: 'root',
      name: rootName,
      type: 'root',
      val: 20
    });

    // Add Developer Nodes
    sortedDevs.forEach(dev => {
      nodes.push({
        id: `dev-${dev.name}`,
        name: dev.name,
        type: 'dev',
        val: 10,
        avatar: dev.avatar,
        color: dev.color
      });

      links.push({
        source: 'root',
        target: `dev-${dev.name}`,
        type: 'root'
      });
    });

    prData.forEach((pr: any) => {
      if (!pr.user) return;
      const dev = sortedDevs.find(d => d.name === pr.user.login);
      if (!dev) return;

      const repoName = pr.repo_name || analyzedEntity;
      
      // Add Repo Node if it doesn't exist
      if (!addedRepos.has(repoName)) {
        addedRepos.add(repoName);
        nodes.push({
          id: `repo-${repoName}`,
          name: repoName.split('/')[1] || repoName,
          type: 'repo',
          val: 15
        });
        
        links.push({
          source: 'root',
          target: `repo-${repoName}`,
          type: 'root'
        });
      }

      nodes.push({
        id: `pr-${pr.id}`,
        name: pr.title,
        type: 'pr',
        val: 2,
        color: dev.color
      });

      // Link PR to Developer
      links.push({
        source: `dev-${dev.name}`,
        target: `pr-${pr.id}`,
        type: 'dev'
      });
      
      // Link PR to Repo
      links.push({
        source: `pr-${pr.id}`,
        target: `repo-${repoName}`,
        type: 'repo'
      });
    });

    return {
      graphData: { nodes, links },
      topDevelopers: sortedDevs,
      topFixDevelopers,
      developerActivity: devActivity,
      developerProjects: devProjects
    };
  }, [prData, filteredPrData.length, analyzedEntity]);

  const languageStats = useMemo(() => {
    const stats: Record<string, number> = {};
    let total = 0;
    
    Object.values(repoLanguages).forEach((lang: string) => {
      stats[lang] = (stats[lang] || 0) + 1;
      total++;
    });

    return Object.entries(stats)
      .sort((a, b) => b[1] - a[1])
      .map(([lang, count]) => ({
        language: lang,
        count,
        percentage: total > 0 ? (count / total) * 100 : 0
      }));
  }, [repoLanguages]);

  const handleProjectClick = (repoFullName: string) => {
    setSelectedProjects(prev => 
      prev.includes(repoFullName) 
        ? prev.filter(p => p !== repoFullName)
        : [...prev, repoFullName]
    );
  };

  return (
    <div className="h-screen w-full bg-[#0b0f19] text-slate-200 font-sans flex flex-col overflow-hidden">
      {/* Header */}
      <header className="bg-[#111827] border-b border-slate-800 z-10 flex-shrink-0">
        <div className="px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Github className="w-5 h-5 text-white" />
            <h1 className="text-lg font-bold tracking-tight text-white">GitHub PR Tree</h1>
          </div>
          
          <div className="flex items-center gap-4 flex-1 max-w-2xl ml-8">
            <form onSubmit={fetchPRs} className="flex-1">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="org, user, or owner/repo (e.g., facebook)"
                  className="block w-full pl-10 pr-24 py-1.5 border border-slate-700 rounded-lg leading-5 bg-[#1f2937] text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-shadow"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="absolute inset-y-1 right-1 px-3 bg-indigo-600 text-white text-xs font-medium rounded-md hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 focus:ring-indigo-500 disabled:opacity-50 transition-colors"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Analyze'}
                </button>
              </div>
            </form>
            <select
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              className="bg-[#1f2937] border border-slate-700 text-white text-sm rounded-lg focus:ring-indigo-500 focus:border-indigo-500 block p-1.5 outline-none"
            >
              <option value="all">All Time</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="1y">Last Year</option>
            </select>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden relative">
        {error && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-red-900/80 border border-red-500/50 rounded-xl p-4 flex items-start gap-3 shadow-2xl backdrop-blur-sm">
            <AlertCircle className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
            <div>
              <h3 className="text-sm font-medium text-red-200">Error fetching data</h3>
              <p className="mt-1 text-sm text-red-300">{error}</p>
            </div>
          </div>
        )}

        {!loading && filteredPrData.length === 0 && !error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center z-20 pointer-events-none">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-800/50 mb-4 backdrop-blur-sm border border-slate-700">
              <Github className="w-8 h-8 text-slate-400" />
            </div>
            <h2 className="text-xl font-semibold text-white">Enter an organization, user, or repository</h2>
            <p className="mt-2 text-slate-400 max-w-md text-center">
              We'll fetch the latest pull requests and generate a force-directed tree showing developer contributions across projects.
            </p>
          </div>
        )}

        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center z-20 bg-[#0b0f19]/80 backdrop-blur-sm">
            <Loader2 className="w-12 h-12 text-indigo-500 animate-spin mb-4" />
            <p className="text-slate-300 font-medium animate-pulse">Analyzing repository data...</p>
          </div>
        )}

        {/* Sidebar */}
        {filteredPrData.length > 0 && (
          <div className="relative flex z-10">
            <div 
              className={cn(
                "bg-[#0d1117]/90 backdrop-blur-md border-r border-slate-800/50 flex flex-col shadow-2xl pb-24 transition-all duration-300 ease-in-out overflow-hidden",
                isSidebarOpen ? "w-80" : "w-0 border-r-0"
              )}
            >
              <div className="w-80 flex flex-col h-full">
                <div className="p-4 border-b border-slate-800/50 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-4 bg-yellow-500 rounded-sm"></div>
                      <h2 className="text-sm font-bold text-yellow-500 uppercase tracking-wider">Contribuições</h2>
                    </div>
                    <button 
                      onClick={() => setIsSidebarOpen(false)}
                      className="text-slate-400 hover:text-white transition-colors p-1 rounded-md hover:bg-slate-800"
                      title="Ocultar menu"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                  </div>
                  
                  <div className="flex flex-wrap bg-slate-800/50 rounded-lg p-1 gap-1">
                    <button 
                      onClick={() => setSidebarTab('all')}
                      className={cn("flex-1 min-w-[60px] text-xs py-1.5 rounded-md transition-colors", sidebarTab === 'all' ? "bg-slate-700 text-white font-medium" : "text-slate-400 hover:text-slate-200")}
                    >
                      Todos
                    </button>
                    <button 
                      onClick={() => setSidebarTab('top5')}
                      className={cn("flex-1 min-w-[60px] text-xs py-1.5 rounded-md transition-colors", sidebarTab === 'top5' ? "bg-slate-700 text-white font-medium" : "text-slate-400 hover:text-slate-200")}
                    >
                      Top 5
                    </button>
                    <button 
                      onClick={() => setSidebarTab('fix')}
                      className={cn("flex-1 min-w-[60px] text-xs py-1.5 rounded-md transition-colors", sidebarTab === 'fix' ? "bg-slate-700 text-white font-medium" : "text-slate-400 hover:text-slate-200")}
                    >
                      Fix
                    </button>
                    <button 
                      onClick={() => setSidebarTab('languages')}
                      className={cn("flex-1 min-w-[70px] text-xs py-1.5 rounded-md transition-colors", sidebarTab === 'languages' ? "bg-slate-700 text-white font-medium" : "text-slate-400 hover:text-slate-200")}
                    >
                      Linguagens
                    </button>
                    <button 
                      onClick={() => setSidebarTab('projects')}
                      className={cn("flex-1 min-w-[60px] text-xs py-1.5 rounded-md transition-colors", sidebarTab === 'projects' ? "bg-slate-700 text-white font-medium" : "text-slate-400 hover:text-slate-200")}
                    >
                      Projetos
                    </button>
                  </div>
                </div>
                
                <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
                  {sidebarTab === 'projects' ? (
                    Object.keys(repoLanguages).length > 0 ? (
                      <div className="space-y-2">
                        {Object.entries(repoLanguages).map(([repoName, lang]) => (
                          <div 
                            key={repoName} 
                            onClick={() => handleProjectClick(repoName)}
                            className={cn(
                              "p-3 rounded-lg border cursor-pointer transition-colors group",
                              selectedProjects.length === 0 || selectedProjects.includes(repoName) 
                                ? "bg-indigo-500/20 border-indigo-500/50" 
                                : "bg-slate-800/40 border-slate-700/50 hover:bg-slate-700/50"
                            )}
                          >
                            <div className="flex justify-between items-center">
                              <span className={cn(
                                "text-sm font-bold transition-colors truncate pr-2",
                                selectedProjects.length === 0 || selectedProjects.includes(repoName) ? "text-indigo-300" : "text-slate-200 group-hover:text-indigo-400"
                              )} title={repoName}>
                                {repoName.split('/')[1] || repoName}
                              </span>
                              <span className="text-xs font-mono bg-slate-900 px-2 py-1 rounded text-slate-400 flex-shrink-0">
                                {lang}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-sm text-slate-400 text-center py-4">Nenhum projeto encontrado</div>
                    )
                  ) : sidebarTab === 'languages' ? (
                    languageStats.length > 0 ? (
                      <div className="space-y-4">
                        {languageStats.map((stat, idx) => (
                          <div key={stat.language} className="bg-slate-800/40 p-3 rounded-lg border border-slate-700/50">
                            <div className="flex justify-between items-center mb-2">
                              <span className="text-sm font-bold text-slate-200">{stat.language}</span>
                              <span className="text-xs font-mono text-slate-400">{stat.count} projeto{stat.count !== 1 ? 's' : ''}</span>
                            </div>
                            <div className="w-full bg-slate-900 rounded-full h-2">
                              <div 
                                className="bg-indigo-500 h-2 rounded-full" 
                                style={{ width: `${stat.percentage}%` }}
                              ></div>
                            </div>
                            <div className="text-right mt-1">
                              <span className="text-xs text-slate-500">{stat.percentage.toFixed(1)}%</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-sm text-slate-400 text-center py-4">Nenhuma linguagem encontrada</div>
                    )
                  ) : sidebarTab === 'fix' ? (
                    topFixDevelopers.length > 0 ? (
                      topFixDevelopers.map((dev, idx) => (
                        <div 
                          key={dev.name} 
                          className={cn(
                            "flex items-center gap-3 group p-2 rounded-lg cursor-pointer transition-colors -mx-2",
                            selectedNodeId === `dev-${dev.name}` ? "bg-slate-800/80" : "hover:bg-slate-800/40"
                          )}
                          onClick={() => setSelectedNodeId(selectedNodeId === `dev-${dev.name}` ? null : `dev-${dev.name}`)}
                        >
                          <div 
                            className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-slate-900 flex-shrink-0"
                            style={{ backgroundColor: dev.color || '#3b82f6' }}
                          >
                            {idx + 1}
                          </div>
                          <img 
                            src={dev.avatar} 
                            alt={dev.name} 
                            className="w-10 h-10 rounded-full border-2 border-slate-800 group-hover:border-slate-600 transition-colors"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-slate-200 truncate">{dev.name}</p>
                            <p className="text-xs text-slate-400">{(dev as any).fixCount} Fix PRs</p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-sm text-slate-400 text-center py-4">Nenhum fix encontrado</div>
                    )
                  ) : (
                    (sidebarTab === 'top5' ? topDevelopers.slice(0, 5) : topDevelopers).map((dev, idx) => (
                <div 
                  key={dev.name} 
                  className={cn(
                    "flex items-center gap-3 group p-2 rounded-lg cursor-pointer transition-colors -mx-2",
                    selectedNodeId === `dev-${dev.name}` ? "bg-slate-800/80" : "hover:bg-slate-800/40"
                  )}
                  onClick={() => setSelectedNodeId(selectedNodeId === `dev-${dev.name}` ? null : `dev-${dev.name}`)}
                >
                  {/* Rank Badge */}
                  <div 
                    className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-slate-900 flex-shrink-0"
                    style={{ backgroundColor: dev.color }}
                  >
                    {idx + 1}
                  </div>
                  
                  {/* Avatar */}
                  <img 
                    src={dev.avatar} 
                    alt={dev.name} 
                    className="w-10 h-10 rounded-full border-2 border-slate-800 group-hover:border-slate-600 transition-colors"
                  />
                  
                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-200 truncate">{dev.name}</p>
                    <p className="text-xs text-slate-400">{dev.size} PRs</p>
                    
                    {/* Progress Bar */}
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div 
                          className="h-full rounded-full transition-all duration-1000 ease-out"
                          style={{ 
                            width: `${dev.percentage}%`,
                            backgroundColor: dev.color 
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono w-8 text-right">
                        {dev.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
            </div>
          </div>
        </div>

        {/* Toggle Button (when closed) */}
        {!isSidebarOpen && (
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="absolute top-4 left-0 bg-[#0d1117]/90 border border-l-0 border-slate-800/50 p-2 rounded-r-md text-slate-400 hover:text-white z-50 shadow-lg backdrop-blur-md transition-colors hover:bg-slate-800"
            title="Mostrar menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
      </div>
    )}

    {/* Graph Area */}
        <div className="flex-1 relative bg-[#0b0f19] pb-24">
          {filteredPrData.length > 0 && (
            <ForceGraph 
              nodes={graphData.nodes} 
              links={graphData.links} 
              selectedNodeId={selectedNodeId}
              onNodeClick={(node) => {
                if (node.type === 'dev' || node.type === 'repo' || node.type === 'pr') {
                  setSelectedNodeId(selectedNodeId === node.id ? null : node.id);
                } else {
                  setSelectedNodeId(null);
                }
              }}
            />
          )}
          
          {/* Timestamp overlay (like in the image) */}
          {prData.length > 0 && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 text-slate-300 text-sm font-mono pointer-events-none bg-[#0b0f19]/60 px-4 py-1.5 rounded-full backdrop-blur-md border border-slate-700/50 shadow-lg z-10">
              {new Date(prData[prData.length - 1].created_at).toLocaleString('en-US', { 
                weekday: 'short', 
                year: 'numeric', 
                month: 'short', 
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </div>
          )}
        </div>

        {/* Right Sidebar for Selected Developer */}
        {selectedNodeId && selectedNodeId.startsWith('dev-') && topDevelopers.find(d => `dev-${d.name}` === selectedNodeId) && (
          <div className="w-80 bg-[#0d1117]/95 backdrop-blur-md border-l border-slate-800/50 flex flex-col z-10 shadow-2xl pb-24 absolute right-0 top-0 bottom-0">
            <div className="p-4 border-b border-slate-800/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-4 bg-indigo-500 rounded-sm"></div>
                <h2 className="text-sm font-bold text-indigo-400 uppercase tracking-wider">Developer Details</h2>
              </div>
              <button 
                onClick={() => setSelectedNodeId(null)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
              {selectedNodeId && topDevelopers.find(d => d.name === selectedNodeId.replace('dev-', '')) && (
                <DeveloperDetails 
                  dev={topDevelopers.find(d => d.name === selectedNodeId.replace('dev-', ''))!} 
                  activity={developerActivity.get(selectedNodeId.replace('dev-', '')) || []} 
                  projects={developerProjects.get(selectedNodeId.replace('dev-', '')) || new Map()} 
                />
              )}
            </div>
          </div>
        )}

        {/* Player Controls */}
        {filteredPrData.length > 0 && (
          <div className="absolute bottom-0 left-0 right-0 bg-[#111827]/90 backdrop-blur-md border-t border-slate-800 p-4 flex items-center gap-6 z-20">
            <button 
              onClick={() => {
                if (playbackIndex >= filteredPrData.length) {
                  setPlaybackIndex(0);
                }
                setIsPlaying(!isPlaying);
              }}
              className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center hover:bg-indigo-500 text-white transition-colors flex-shrink-0 shadow-lg shadow-indigo-900/20"
            >
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-1" />}
            </button>
            
            <div className="flex-1 flex flex-col gap-2">
              <input 
                type="range" 
                min="0" 
                max={filteredPrData.length} 
                value={playbackIndex}
                onChange={(e) => {
                  setPlaybackIndex(Number(e.target.value));
                  setIsPlaying(false);
                }}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
              <div className="flex justify-between text-xs text-slate-400 font-mono px-1">
                <span>{filteredPrData[0] ? new Date(filteredPrData[0].created_at).toLocaleDateString() : ''}</span>
                <span className="text-indigo-400 font-bold">
                  {playbackIndex > 0 && filteredPrData[playbackIndex - 1] ? new Date(filteredPrData[playbackIndex - 1].created_at).toLocaleDateString() : 'Start'}
                </span>
                <span>{filteredPrData[filteredPrData.length - 1] ? new Date(filteredPrData[filteredPrData.length - 1].created_at).toLocaleDateString() : ''}</span>
              </div>
            </div>
            
            <div className="flex items-center gap-3 flex-shrink-0">
              <select 
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                className="bg-[#1f2937] border border-slate-700 rounded-md px-2 py-1.5 text-sm text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value={1}>1x Speed</option>
                <option value={2}>2x Speed</option>
                <option value={5}>5x Speed</option>
                <option value={10}>10x Speed</option>
              </select>
              
              <div className="text-sm text-slate-300 font-mono w-24 text-right bg-[#1f2937] py-1.5 px-3 rounded-md border border-slate-700">
                {playbackIndex} / {filteredPrData.length}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Custom Scrollbar Styles */}
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #334155;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #475569;
        }
      `}} />
    </div>
  );
}

