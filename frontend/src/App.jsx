import React, { useState } from 'react';
import Home from './pages/Home';
import Closet from './pages/Closet';
import Navbar from './components/Navbar';

function App() {
  const [screen, setScreen] = useState('upload'); // 'upload' | 'closet'

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar activeScreen={screen} onChangeScreen={setScreen} />
      {screen === 'upload' ? (
        <Home onGoToCloset={() => setScreen('closet')} />
      ) : (
        <Closet />
      )}
    </div>
  );
}

export default App;
