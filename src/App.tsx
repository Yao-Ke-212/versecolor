import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import IntersectObserver from '@/components/common/IntersectObserver';
import { ScrollRestoration } from '@/components/common/ScrollRestoration';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { LangProvider } from '@/contexts/LangContext';
import { IllustrationTaskProvider } from '@/contexts/IllustrationTaskContext';
import { IllustrationTaskWidget } from '@/components/IllustrationTaskWidget';
import { RouteGuard } from '@/components/common/RouteGuard';
import { CustomCursor } from '@/components/CustomCursor';
import { routes } from './routes';

const App: React.FC = () => {
  return (
    <Router>
      <LangProvider>
      <AuthProvider>
        <RouteGuard>
          <IntersectObserver />
          <ScrollRestoration />
          <IllustrationTaskProvider>
            <div className="flex flex-col min-h-screen">
              <main className="flex-grow">
                <Routes>
                  {routes.map((route, index) => (
                    <Route
                      key={index}
                      path={route.path}
                      element={route.element}
                    />
                  ))}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
            </div>
            {/* 全局意境图任务浮动小组件（离开比对页仍显示进度并可跳回） */}
            <IllustrationTaskWidget />
          </IllustrationTaskProvider>
          <Toaster />
          <CustomCursor />
        </RouteGuard>
      </AuthProvider>
      </LangProvider>
    </Router>
  );
};

export default App;
