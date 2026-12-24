import React from "react";

// Last resort: a tool that fails to draw says so, and the other tools and their
// results stay.
export default class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="panel">
        <p className="alert" role="alert">{this.props.name} could not show its results: {this.state.error.message}. Your other tools are unaffected.</p>
        <button type="button" className="button secondary" onClick={() => this.setState({ error: null })}>Reload {this.props.name}</button>
      </div>
    );
  }
}
