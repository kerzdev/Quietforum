import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ForumShell } from "./components/ForumShell";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import BoardPage from "./pages/Board";
import ThreadPage from "./pages/Thread";
import SubmitPage from "./pages/Submit";
import LoginPage from "./pages/Login";
import AboutPage from "./pages/About";
import { InboxPage, MePage } from "./pages/Me";
import AdminPage from "./pages/Admin";

function Router() {
  return <ForumShell><Switch>
    <Route path="/" component={Home}/>
    <Route path="/b/:slug/post/:id" component={ThreadPage}/>
    <Route path="/b/:slug" component={BoardPage}/>
    <Route path="/submit" component={SubmitPage}/>
    <Route path="/login" component={LoginPage}/>
    <Route path="/register" component={LoginPage}/>
    <Route path="/about" component={AboutPage}/>
    <Route path="/me/inbox" component={InboxPage}/>
    <Route path="/me" component={MePage}/>
    <Route path="/admin" component={AdminPage}/>
    <Route path="/404" component={NotFound}/>
    <Route component={NotFound}/>
  </Switch></ForumShell>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster/><Router/></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
