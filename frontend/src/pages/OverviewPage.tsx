import { ArrowRight, ArrowUpRight, Clock3, MapPinned, Package, Route as RouteIcon, Truck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useOverview } from '../lib/queries';
import { getStoredUser } from '../lib/auth';
import { QueryState, StatusBadge } from '../components/Ui';
import type { DashboardData } from '../lib/api';

export function OverviewPage() {
 const query=useOverview();
 const user=getStoredUser();
 const roleLabel=user?.role==='admin'?'admin':'dispatcher';
 const todayLabel=new Intl.DateTimeFormat(undefined,{weekday:'long'}).format(new Date()).toUpperCase();
 return <QueryState query={query}>
  {(data:DashboardData)=><div className="page-stack">
   <section className="welcome-row"><div><div className="eyebrow">{todayLabel} · LIVE OPERATIONS</div><h2>Good to see you, {roleLabel}.</h2><p className="muted">Here’s what’s moving across your delivery network today.</p></div><Link className="button primary" to="/planner"><RouteIcon size={16}/> Plan a route</Link></section>
   <section className="kpi-grid">
    <Kpi title="Orders today" value={data.orders_today} icon={<Package size={18}/>} delta="From today’s schedule" tone="pink"/>
    <Kpi title="Active routes" value={data.active_routes} icon={<RouteIcon size={18}/>} delta="Currently in progress" tone="purple"/>
    <Kpi title="Drivers on shift" value={data.active_drivers} icon={<Users size={18}/>} delta="Reporting in real time" tone="blue"/>
    <Kpi title="On-time delivery" value={`${Number(data.on_time_rate ?? 0).toFixed(1)}%`} icon={<Clock3 size={18}/>} delta="Completed deliveries" tone="green"/>
   </section>
   <section className="overview-grid">
    <div className="panel chart-panel"><div className="panel-head"><div><div className="section-kicker">DELIVERY PERFORMANCE</div><h3>Delivery volume</h3></div><div className="chart-legend"><i className="legend-delivered"/>Delivered<i className="legend-failed"/>Failed</div></div>
     {data.delivery_trend?.length ? <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.delivery_trend} barGap={5}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,.07)"/><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{fill:'#85858f',fontSize:11}}/><YAxis tickLine={false} axisLine={false} tick={{fill:'#85858f',fontSize:11}} width={30}/><Tooltip contentStyle={{background:'#1b1a20',border:'1px solid #33313b',borderRadius:12,color:'#fff'}} cursor={{fill:'rgba(255,255,255,.03)'}}/><Bar dataKey="delivered" fill="#fa4b72" radius={[4,4,0,0]} maxBarSize={24}/><Bar dataKey="failed" fill="#6c4457" radius={[4,4,0,0]} maxBarSize={24}/></BarChart></ResponsiveContainer></div> : <div className="chart-empty">Performance history will appear as delivery activity is recorded.</div>}
    </div>
    <div className="panel route-panel"><div className="panel-head"><div><div className="section-kicker">ON THE ROAD</div><h3>Active routes</h3></div><Link className="small-link" to="/tracking">Live map <ArrowRight size={14}/></Link></div>
     {data.routes?.length ? <div className="route-list">{data.routes.slice(0,4).map(route=><div className="route-item" key={route.id}><div className="route-avatar"><Truck size={16}/></div><div className="route-meta"><strong>{route.name}</strong><small>{route.driver_name || 'Driver unassigned'} · {route.stops?.length ?? 0} stops</small></div><StatusBadge status={route.status}/></div>)}</div> : <div className="mini-empty"><MapPinned size={20}/><span>No active routes reported</span></div>}
    </div>
   </section>
   <section className="panel orders-panel"><div className="panel-head"><div><div className="section-kicker">LATEST ACTIVITY</div><h3>Recent orders</h3></div><Link className="small-link" to="/orders">All orders <ArrowRight size={14}/></Link></div>
    {data.recent_orders?.length ? <div className="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Destination</th><th>Delivery window</th><th>Status</th></tr></thead><tbody>{data.recent_orders.slice(0,5).map(order=><tr key={order.id}><td><strong>{order.reference}</strong></td><td>{order.customer_name}</td><td>{order.address?.city || order.address?.line1 || '—'}</td><td>{order.promised_at ? new Date(order.promised_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '—'}</td><td><StatusBadge status={order.status}/></td></tr>)}</tbody></table></div> : <div className="mini-empty"><Package size={20}/><span>No recent orders returned</span><Link to="/orders">View orders</Link></div>}
   </section>
   <section className="activity-strip"><span className="activity-mark"><Clock3 size={15}/></span><div><strong>Driver activity</strong><span>Shift events and delivery updates</span></div><div className="activity-events">{data.driver_activity?.length ? data.driver_activity.slice(0,3).map(event=><span key={event.id}><b>{event.name}</b> {event.event} <small>{new Date(event.occurred_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small></span>) : <span className="muted">Activity will show here when drivers check in.</span>}</div></section>
  </div>}
 </QueryState>;
}
function Kpi({title,value,icon,delta,tone}:{title:string;value:number|string;icon:React.ReactNode;delta:string;tone:string}) {return <div className="kpi-card"><div className="kpi-top"><span>{title}</span><span className={`kpi-icon ${tone}`}>{icon}</span></div><div className="kpi-value">{value}</div><div className="kpi-note"><span className="kpi-trend"><ArrowUpRight size={13}/></span>{delta}</div></div>}
