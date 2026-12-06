import { Component } from 'react';
import { Logo } from './ui';

// Si algo revienta al pintar, mostramos una salida digna en vez de una pantalla en blanco
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[Sintonía] Error de interfaz:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="fatal">
        <Logo onDark />
        <div className="fatal-body">
          <h1>Se ha cortado la señal</h1>
          <p>Algo ha fallado al mostrar esta pantalla. Recargar suele arreglarlo; tus datos están a salvo.</p>
          <button className="btn signal big" onClick={() => window.location.assign('/')}>Recargar Sintonía</button>
        </div>
      </div>
    );
  }
}
