import React, { useEffect } from 'react';
import { GAME_HTML, startGame } from './game/start';
import './game/game.css';
import './game/frame.css';
import './style.css';

export function App() {
    useEffect(() => { startGame(); }, []);
    return <div className="ct-wrap" dangerouslySetInnerHTML={{ __html: GAME_HTML }} />;
}
